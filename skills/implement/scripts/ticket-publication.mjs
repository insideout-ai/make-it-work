#!/usr/bin/env node
import { artifactJoin, artifactResolve } from '../../../scripts/lib/artifact-path.mjs';

import { createHash, randomUUID } from 'node:crypto';
import { readFile, writeFile } from '../../../scripts/lib/artifact-io.mjs';
import { lstat, realpath, rename, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertRunState, runArtifactName, runDirectory } from './artifact-layout.mjs';
import { atomicWrite, withLock, within } from '../../../scripts/lib/artifacts.mjs';
import { appendAuditCell } from './audit-notes.mjs';
import { decisionCell } from './workflow-decisions.mjs';

const MODES = ['updates', 'comments', 'local'];
const DEFAULT_UPDATES = ['description', 'attachment', 'comment'];
const KINDS = [...DEFAULT_UPDATES, 'complexity'];
const INITIAL_COMPLEXITY_KEY = 'initial-complexity';
const COMPLEXITY_KEY = 'final-complexity';
const SCOPES = [...KINDS, INITIAL_COMPLEXITY_KEY];
const COMPLEXITY_RATINGS = ['Low', 'Medium', 'High'];
const isJira = journal => journal.target.tracker.toLowerCase() === 'jira';
// Known comment-body limits, in characters. A connector-reported limit wins.
const COMMENT_LIMITS = { jira: 32767 };

function commentLimit(tracker, capabilities) {
  const reported = capabilities?.comment_max_chars;
  if (reported !== undefined) {
    if (!Number.isSafeInteger(reported) || reported < 1) fail('capabilities.comment_max_chars must be a positive integer.');
    return reported;
  }
  return COMMENT_LIMITS[String(tracker).toLowerCase()] ?? null;
}
const fail = (message) => { throw new Error(message); };
function text(value, name) {
  if (typeof value !== 'string' || !value.trim()) fail(`${name} must be nonempty text.`);
  return value;
}
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
  return value;
}
export const descriptionHash = (value) => createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
const descriptionFormat = value => value === null ? 'empty' : typeof value === 'string' ? 'text' : value && typeof value === 'object' ? 'structured' : fail('Description must be text, a structured document, or null.');
const hash = (value) => createHash('sha256').update(value).digest('hex');
function targetUrl(value, name) {
  const input = text(value, name).trim();
  if (/[\u0000-\u001f\u007f\\]/.test(input)) fail(name + ' must be a valid absolute HTTP or HTTPS URL.');
  let url;
  try { url = new URL(input); }
  catch { fail(name + ' must be a valid absolute HTTP or HTTPS URL.'); }
  if (!/^https?:\/\//i.test(input) || !['https:', 'http:'].includes(url.protocol)) {
    fail(name + ' must be an absolute HTTP or HTTPS URL.');
  }
  if (url.username || url.password) fail(name + ' must not contain credentials.');
  return url;
}
function target(value) {
  text(value?.tracker, 'target.tracker');
  text(value?.issue, 'target.issue');
  const input = text(value.site, 'target.site').trim();
  const absolute = /^[a-z][a-z0-9+.-]*:\/\//i.test(input);
  if (!absolute && !/^(?:\[[0-9a-f:.]+\]|[^:/\\?#@\s]+)(?::[0-9]+)?$/i.test(input)) {
    fail('target.site must be a hostname with an optional port, or a full HTTP or HTTPS URL.');
  }
  const site = targetUrl(absolute ? input : 'https://' + input, 'target.site');
  const url = targetUrl(value.url, 'target.url');
  if (url.origin !== site.origin) {
    fail('target.url must identify an issue on that site (same scheme, hostname and port as target.site).');
  }
  return { tracker: value.tracker, site: site.origin, issue: value.issue, url: url.href };
}
function consent(mode, decision, allowed = mode === 'local' ? [] : mode === 'comments' ? ['attachment', 'comment'] : DEFAULT_UPDATES) {
  if (!MODES.includes(mode)) fail('Mode must be updates, comments, or local.');
  if (!['user', 'default'].includes(decision?.source)) fail('Decision source must be user or default.');
  if (mode !== 'local' && decision.source !== 'user') fail('Ticket writes require explicit user consent.');
  text(decision.text, 'decision.text');
  if (!Array.isArray(allowed) || new Set(allowed).size !== allowed.length || allowed.some((scope) => !SCOPES.includes(scope) || mode === 'local' ||
      (['description', 'complexity', INITIAL_COMPLEXITY_KEY].includes(scope) && mode !== 'updates'))) fail('Allowed operations exceed the selected publication mode.');
  return [...allowed];
}
const complexityScope = allowed => allowed.includes('complexity') || allowed.includes(INITIAL_COMPLEXITY_KEY);
const operationScope = (kind, key) => kind === 'complexity' && key === INITIAL_COMPLEXITY_KEY ? INITIAL_COMPLEXITY_KEY : kind;
function permitted(journal, kind, capabilities, key) {
  if (!KINDS.includes(kind)) fail('Unsupported publication kind.');
  if (kind === 'complexity' && !isJira(journal)) fail('Complexity publication is supported for Jira only.');
  if (!journal.allowed.includes(operationScope(kind, key))) fail('Publication is outside saved consent.');
  if (capabilities?.[kind] !== true) fail(`Connector lacks ${kind} capability.`);
}
const optionId = value => typeof value === 'string' && /^\d+$/.test(value);
const fieldId = value => typeof value === 'string' && /^customfield_\d+$/.test(value);
const sha256 = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const rationaleLine = value => typeof value === 'string' && value.trim() !== '' && !/[\r\n]/.test(value);
function complexityUpdate(journal, key, input, evidence) {
  const initial = key === INITIAL_COMPLEXITY_KEY;
  const preserveExisting = initial || evidence?.preserveExisting === true;
  const value = initial ? input.estimate?.value : evidence?.jira_complexity;
  if (initial && !sha256(evidence?.spec_hash)) fail('Initial Jira Complexity requires the first accepted spec checkpoint.');
  if (!COMPLEXITY_RATINGS.includes(value) && (preserveExisting || value !== 'Unknown')) {
    return { reason: 'No supported Complexity rating to publish.' };
  }
  if (initial && (input.estimate.spec_hash !== evidence.spec_hash || !rationaleLine(input.estimate.rationale))) {
    fail('Supply a one-line estimate rationale and the current accepted spec hash.');
  }
  const fields = Object.entries(input.editable_fields ?? {}).filter(([, field]) => field?.name === 'Complexity');
  if (fields.length !== 1) return { reason: 'The issue has no unique editable Complexity field.' };
  const [field_id, field] = fields[0];
  if (!fieldId(field_id) || field.schema?.custom !== 'com.atlassian.jira.plugin.system.customfieldtypes:select' ||
      !Array.isArray(field.operations) || !field.operations.includes('set') || !Array.isArray(field.allowedValues)) {
    return { reason: 'Complexity is not an editable single-select field.' };
  }
  const matches = field.allowedValues.filter(option => option?.value === value && option.disabled !== true);
  if (matches.length !== 1 || !optionId(matches[0].id)) return { reason: `The issue does not permit a unique Complexity option for ${value}.` };
  const option_id = matches[0].id;
  const current = input.issue_fields?.[field_id];
  if (current !== null && !optionId(current?.id)) return { reason: 'The current Complexity value could not be verified.' };
  const previous_option_id = current?.id ?? null;
  if (preserveExisting) {
    const estimate = initial ? null : journal.operations.find(op => op.key === INITIAL_COMPLEXITY_KEY && op.status === 'succeeded');
    if (estimate) {
      if (estimate.receipt.field_id !== field_id || estimate.receipt.option_id !== previous_option_id) {
        return { reason: 'Jira Complexity changed after this run published its estimate. Preserved the current value.' };
      }
    } else if (current !== null) {
      const liveOptions = field.allowedValues.filter(option => option?.id === previous_option_id);
      if (liveOptions.length !== 1 || liveOptions[0].value !== 'Unknown' || (current.value !== undefined && current.value !== 'Unknown')) {
        return { reason: 'Jira already has a Complexity value. Preserved the current value.' };
      }
    }
  }
  if (previous_option_id === option_id) return { reason: 'The issue already has the desired Complexity value.' };
  if (value === 'Unknown' && previous_option_id !== null) return { reason: 'The issue already has a Complexity value.' };
  const payload = { value, field_id, option_id, previous_option_id };
  return { payload: initial ? { ...payload, spec_hash: evidence.spec_hash, rationale: input.estimate.rationale.trim() }
    : { ...payload, package_sha256: evidence.sha256 } };
}

function validateComplexityOperation(op) {
  const payload = JSON.parse(op.content);
  const validSource = op.key === INITIAL_COMPLEXITY_KEY
    ? COMPLEXITY_RATINGS.includes(payload?.value) && sha256(payload.spec_hash) && rationaleLine(payload.rationale)
    : op.key === COMPLEXITY_KEY && [...COMPLEXITY_RATINGS, 'Unknown'].includes(payload?.value) && sha256(payload.package_sha256);
  if (!validSource ||
      !fieldId(payload.field_id) || !optionId(payload.option_id) ||
      (payload.previous_option_id !== null && (!optionId(payload.previous_option_id) || payload.value === 'Unknown'))) fail('Invalid Jira Complexity operation.');
  return payload;
}

function requireComplexityReceipt(journal, operation, receipt) {
  const payload = validateComplexityOperation(operation);
  if (receipt.issue !== journal.target.issue || receipt.field_id !== payload.field_id || receipt.option_id !== payload.option_id) {
    fail('A successful Complexity update requires the actual issue, field and option read back from Jira.');
  }
}
function descriptionMatches(journal, input) {
  if (!Object.hasOwn(input, 'current_description')) fail('Read the current description before replacing it.');
  if (descriptionHash(input.current_description) !== journal.description_baseline) fail('Live description changed; reconcile before replacement.');
}
const hasDescription = (value) => value !== null && value !== '';
function backupContent(description) {
  // Retain rich-text structure losslessly when the tracker did not return plain text.
  const body = typeof description === 'string' ? description : `\`\`\`json\n${JSON.stringify(canonical(description), null, 2)}\n\`\`\``;
  return `## Original description before refinement\n\nPreserved before a description update as a historical snapshot, not the refined requirements.\n\n${body}`;
}
function requireDescriptionBackup(journal, description) {
  if (!hasDescription(description)) return;
  const fingerprint = descriptionHash(description);
  if (!journal.operations.some((op) => op.kind === 'comment' && op.backup_hash === fingerprint && op.status === 'succeeded')) {
    fail('Confirm the original-description backup comment before replacing this description.');
  }
}
function attachmentFilename(value) {
  if (typeof value !== 'string' || !value || path.basename(value) !== value || /[\\/\r\n]/.test(value) || ['.', '..'].includes(value)) fail('Attachment requires a plain filename.');
}
function artifactCommentScope(value = false, allowed) {
  if (typeof value !== 'boolean' || (value && !allowed.includes('comment'))) fail('Artifact comments require explicit comment scope.');
  return value;
}

export function validatePublication(journal) {
  if (journal?.version !== 1 || !Array.isArray(journal.operations)) fail('Invalid publication journal.');
  text(journal.ticket, 'journal.ticket');
  text(journal.run_id, 'journal.run_id');
  text(journal.workflow_start, 'journal.workflow_start');
  if (journal.initialization_hash !== undefined && !/^[a-f0-9]{64}$/.test(journal.initialization_hash)) fail('Invalid publication initialization hash.');
  target(journal.target);
  if (!Object.hasOwn(journal, 'original_description') || !/^[a-f0-9]{64}$/.test(journal.description_baseline ?? '')) fail('Publication journal lacks a description snapshot/baseline.');
  if (journal.original_description_format !== undefined && journal.original_description_format !== descriptionFormat(journal.original_description)) fail('Description format disagrees with the captured representation.');
  if (!Number.isSafeInteger(journal.consent_revision) || journal.consent_revision < 1 || !Array.isArray(journal.decisions) || journal.decisions.length !== journal.consent_revision) fail('Invalid publication consent history.');
  for (const item of journal.decisions) {
    if (!Array.isArray(item.allowed)) fail('Publication decision lacks its allowed operations.');
    consent(item.mode, item, item.allowed);
    if (complexityScope(item.allowed) && !isJira(journal)) fail('Complexity publication is supported for Jira only.');
    artifactCommentScope(item.artifact_comments, item.allowed);
  }
  if (journal.mode !== journal.decisions.at(-1).mode) fail('Publication mode disagrees with saved consent.');
  const allowed = consent(journal.mode, journal.decisions.at(-1), journal.allowed);
  if (!Array.isArray(journal.allowed) || allowed.length !== journal.decisions.at(-1).allowed.length || allowed.some((kind) => !journal.decisions.at(-1).allowed.includes(kind))) fail('Allowed operations disagree with saved consent.');
  const artifactComments = artifactCommentScope(journal.artifact_comments, allowed);
  if (artifactComments !== (journal.decisions.at(-1).artifact_comments ?? false)) fail('Artifact-comment scope disagrees with saved consent.');
  const ids = new Set();
  for (const op of journal.operations) {
    text(op.id, 'operation.id');
    if (ids.has(op.id)) fail('Duplicate publication operation ID.');
    ids.add(op.id);
    if (!KINDS.includes(op.kind) || !['prepared', 'in-flight', 'succeeded', 'failed', 'unknown', 'cancelled'].includes(op.status)) fail('Invalid publication operation.');
    text(op.key, 'operation.key');
    text(op.content, 'operation.content');
    if (hash(op.content) !== op.content_hash) fail('Prepared content hash does not match.');
    if (op.source_hash !== undefined && hash(op.source_content ?? op.content) !== op.source_hash) fail('Artifact source hash does not match.');
    if (!Number.isSafeInteger(op.consent_revision) || op.consent_revision < 1 || op.consent_revision > journal.consent_revision) fail('Invalid operation consent revision.');
    if (!journal.decisions[op.consent_revision - 1].allowed.includes(operationScope(op.kind, op.key))) fail('Operation was prepared outside saved consent.');
    if (op.attachment_fallback && (op.kind !== 'comment' || journal.decisions[op.consent_revision - 1].artifact_comments !== true)) fail('Artifact comment was prepared outside saved consent.');
    if (op.kind === 'attachment') attachmentFilename(op.filename);
    else if (op.filename !== null) fail('Only attachments have filenames.');
    if (op.kind === 'complexity') validateComplexityOperation(op);
    if (op.backup_hash !== undefined || Object.hasOwn(op, 'backup_description')) {
      if (op.kind !== 'comment' || !Object.hasOwn(op, 'backup_description') || !hasDescription(op.backup_description) ||
          op.backup_hash !== descriptionHash(op.backup_description) || op.key !== `description-backup:${op.backup_hash}` ||
          op.content !== backupContent(op.backup_description)) fail('Invalid original-description backup.');
    }
    if (op.status === 'succeeded') {
      text(op.receipt?.id, 'receipt.id');
      if (op.kind === 'description' && !Object.hasOwn(op.receipt, 'description')) fail('A successful description operation requires its remote description.');
      if (op.kind === 'complexity') requireComplexityReceipt(journal, op, op.receipt);
    }
  }
  return journal;
}

/** Local bookkeeping only: this module never calls a connector or grants consent. */
export function initializePublication({ ticket, workflow_start }, input) {
  const mode = input.mode ?? 'local';
  const decision = input.decision ?? { source: 'default', text: 'No ticket-write consent supplied.' };
  const allowed = consent(mode, decision, input.allowed);
  const artifact_comments = artifactCommentScope(input.artifact_comments, allowed);
  if (!Object.hasOwn(input, 'original_description')) fail('Save the original tracker description, including null for an empty description.');
  const now = new Date().toISOString();
  const resolvedTarget = target(input.target);
  if (complexityScope(allowed) && resolvedTarget.tracker.toLowerCase() !== 'jira') fail('Complexity publication is supported for Jira only.');
  return {
    version: 1, ticket, workflow_start, run_id: randomUUID(), target: resolvedTarget,
    original_description: input.original_description,
    original_description_format: descriptionFormat(input.original_description),
    description_baseline: descriptionHash(input.original_description),
    mode, allowed, artifact_comments, consent_revision: 1, decisions: [{ mode, ...decision, allowed, artifact_comments, at: now }], operations: [],
  };
}

function checkUnresolvedComplexity(journal) {
  const unresolved = journal.operations.find(op => op.kind === 'complexity' && ['in-flight', 'unknown'].includes(op.status));
  if (unresolved) fail(`Reconcile unresolved operation ${unresolved.id} before publishing this update.`);
}

export function updatePublication(previous, action, input = {}, complexityEvidence = null) {
  const journal = structuredClone(validatePublication(previous));
  const now = new Date().toISOString();
  if (action === 'consent') {
    const allowed = consent(input.mode, input.decision, input.allowed);
    if (complexityScope(allowed) && !isJira(journal)) fail('Complexity publication is supported for Jira only.');
    const artifact_comments = artifactCommentScope(input.artifact_comments ?? (journal.artifact_comments === true && allowed.includes('comment')), allowed);
    if (input.decision.source !== 'user') fail('Consent changes require an explicit user instruction.');
    journal.mode = input.mode;
    journal.allowed = allowed;
    journal.artifact_comments = artifact_comments;
    journal.consent_revision += 1;
    journal.decisions.push({ mode: input.mode, ...input.decision, allowed, artifact_comments, at: now });
    return { journal, result: { mode: journal.mode } };
  }
  if (action === 'baseline') {
    consent('updates', input.decision);
    if (!journal.allowed.includes('description')) fail('Description reconciliation requires description-write consent.');
    if (journal.operations.some((op) => op.kind === 'description' && ['in-flight', 'unknown'].includes(op.status))) fail('Reconcile the unresolved description write first.');
    if (!Object.hasOwn(input, 'current_description')) fail('A reviewed live description is required.');
    journal.description_baseline = descriptionHash(input.current_description);
    for (const op of journal.operations) {
      if (op.kind === 'description' && op.status === 'prepared') op.status = 'cancelled';
    }
    journal.description_reconciliations ??= [];
    journal.description_reconciliations.push({ description: input.current_description, decision: input.decision, at: now });
    return { journal, result: { description_baseline: journal.description_baseline } };
  }
  const preparingBackup = action === 'prepare-backup';
  if (preparingBackup) {
    permitted(journal, 'description', input.capabilities);
    descriptionMatches(journal, input);
    if (journal.operations.some((op) => op.kind === 'description' && ['in-flight', 'unknown'].includes(op.status))) fail('Reconcile the unresolved description write before preparing its backup.');
    if (!hasDescription(input.current_description)) return { journal, result: { action: 'skip', reason: 'The current description is empty.' } };
    input = { ...input, kind: 'comment', key: `description-backup:${descriptionHash(input.current_description)}`, content: backupContent(input.current_description), filename: null };
  }
  if (action === 'prepare' && (input.kind === 'complexity' || [COMPLEXITY_KEY, INITIAL_COMPLEXITY_KEY].includes(input.key))) fail('Use prepare-complexity or prepare-initial-complexity for Jira Complexity.');
  const preparingComplexity = action === 'prepare-initial-complexity' ? INITIAL_COMPLEXITY_KEY
    : action === 'prepare-complexity' ? COMPLEXITY_KEY : null;
  if (preparingComplexity) {
    permitted(journal, 'complexity', input.capabilities, preparingComplexity);
    checkUnresolvedComplexity(journal);
    const attempts = journal.operations.filter(op => op.key === preparingComplexity);
    const done = attempts.find(op => op.status === 'succeeded');
    if (done) return { journal, result: { action: 'skip', operation: done } };
    if (attempts.some(op => op.status === 'failed') && input.retry !== true) fail('A failed publication requires an explicit retry request.');
    const { reason, payload } = complexityUpdate(journal, preparingComplexity, input, complexityEvidence);
    if (!payload) return { journal, result: { action: 'skip', reason } };
    input = { kind: 'complexity', key: preparingComplexity, content: JSON.stringify(payload), capabilities: input.capabilities, retry: input.retry };
  }
  if (action === 'prepare' || preparingBackup || preparingComplexity) {
    if (!preparingBackup && input.key?.startsWith('description-backup:')) fail('Use prepare-backup for an original-description backup.');
    const artifactRequest = input.kind === 'attachment' && input.fallback_to_comment === true;
    if (artifactRequest && (input.capabilities?.attachment !== true || !journal.allowed.includes('attachment'))) {
      if (journal.artifact_comments !== true) fail('Artifact-comment fallback is outside saved consent.');
      input = { ...input, kind: 'comment', filename: undefined };
    } else if (artifactRequest && input.source_content !== undefined) {
      input = { ...input, content: input.source_content };
    }
    permitted(journal, input.kind, input.capabilities, input.key);
    text(input.key, 'key');
    text(input.content, 'content');
    const limit = input.kind === 'comment' ? commentLimit(journal.target.tracker, input.capabilities) : null;
    if (limit !== null && input.content.length > limit) {
      // Checked before anything is journaled, so the caller can retry with a summary.
      if (preparingBackup) return { journal, result: { action: 'defer', reason: `The original description (${input.content.length} characters as a backup comment) exceeds the ${limit}-character comment limit; defer the replacement.`, limit, length: input.content.length } };
      return { journal, result: { action: 'summary-required', reason: `The comment is ${input.content.length} characters; the tracker limit is ${limit}. Prepare again with a labelled summary as content and the full snapshot as source_content.`, limit, length: input.content.length } };
    }
    if (input.kind === 'attachment') attachmentFilename(input.filename);
    else if (input.filename != null) fail('Only attachments have filenames.');
    const contentHash = hash(input.content);
    const sourceContent = artifactRequest ? text(input.source_content ?? input.content, 'source_content') : null;
    const sourceHash = artifactRequest ? hash(sourceContent) : null;
    const matching = journal.operations.filter((op) => op.key === input.key && (artifactRequest
      ? ((op.kind === 'attachment' || op.attachment_fallback === true) && (op.source_hash ?? op.content_hash) === sourceHash)
      : (op.kind === input.kind && op.content_hash === contentHash && op.filename === (input.filename ?? null))));
    // An unresolved write blocks even a changed payload for the same logical update.
    const unresolved = journal.operations.find((op) => (op.key === input.key || (op.kind === 'description' && input.kind === 'description')) && ['in-flight', 'unknown'].includes(op.status));
    if (unresolved) fail(`Reconcile unresolved operation ${unresolved.id} before publishing this update.`);
    if (input.kind === 'description') descriptionMatches(journal, input);
    // Description is a replaceable field; an older successful version may since have been superseded.
    const latestDescription = journal.operations.filter((op) => op.kind === 'description' && op.status === 'succeeded').at(-1);
    const done = input.kind === 'description'
      ? matching.find((op) => op.id === latestDescription?.id && journal.description_baseline === descriptionHash(op.receipt.description))
      : matching.find((op) => op.status === 'succeeded');
    if (done) return { journal, result: { action: 'skip', operation: done } };
    const prepared = matching.find((op) => op.kind === input.kind && op.content_hash === contentHash && op.status === 'prepared' && op.consent_revision === journal.consent_revision);
    if (prepared) return { journal, result: { action: 'ready', operation: prepared } };
    const priorAttempts = artifactRequest ? journal.operations.filter((op) => op.key === input.key) : matching;
    if (priorAttempts.some((op) => op.status === 'failed') && input.retry !== true) fail('A failed publication requires an explicit retry request.');
    for (const op of journal.operations) {
      if ((op.key === input.key || (op.kind === 'description' && input.kind === 'description')) && op.status === 'prepared') op.status = 'cancelled';
    }
    const operation = {
      id: randomUUID(), kind: input.kind, key: input.key, content: input.content,
      content_hash: contentHash, filename: input.filename ?? null,
      consent_revision: journal.consent_revision, status: 'prepared', prepared_at: now,
    };
    if (artifactRequest && input.kind === 'comment') operation.attachment_fallback = true;
    if (artifactRequest) {
      operation.source_hash = sourceHash;
      if (sourceContent !== input.content) operation.source_content = sourceContent;
    }
    if (preparingBackup) {
      operation.backup_description = input.current_description;
      operation.backup_hash = descriptionHash(input.current_description);
    }
    journal.operations.push(operation);
    return { journal, result: { action: 'ready', operation } };
  }
  const operation = journal.operations.find((op) => op.id === input.operation_id);
  if (!operation) fail('Unknown publication operation.');
  if (action === 'begin') {
    permitted(journal, operation.kind, input.capabilities, operation.key);
    if (operation.status !== 'prepared') fail('Only a prepared operation can begin; reconcile uncertain writes instead of retrying.');
    if (operation.consent_revision !== journal.consent_revision) fail('Consent changed; prepare this update again.');
    if (hash(operation.content) !== operation.content_hash) fail('Prepared content hash does not match.');
    if (operation.kind === 'complexity') {
      checkUnresolvedComplexity(journal);
      const estimate = operation.key === INITIAL_COMPLEXITY_KEY ? validateComplexityOperation(operation) : undefined;
      const { payload } = complexityUpdate(journal, operation.key, { ...input, estimate }, complexityEvidence);
      if (!payload || JSON.stringify(payload) !== operation.content) fail('Complexity, its allowed options, or the assessment evidence changed after preparation.');
    }
    if (operation.kind === 'description') {
      descriptionMatches(journal, input);
      requireDescriptionBackup(journal, input.current_description);
    }
    if (operation.backup_hash !== undefined) {
      permitted(journal, 'description', input.capabilities);
      descriptionMatches(journal, input);
      if (descriptionHash(input.current_description) !== operation.backup_hash) fail('Live description changed since backup preparation.');
    }
    operation.status = 'in-flight';
    operation.started_at = now;
    return { journal, result: { target: journal.target, operation } };
  }
  if (action === 'record' || action === 'reconcile') {
    const reconciling = action === 'reconcile';
    if (!(reconciling ? ['in-flight', 'unknown'] : ['in-flight']).includes(operation.status)) fail('Operation is not awaiting a result.');
    if (!(reconciling ? ['succeeded', 'not-applied'] : ['succeeded', 'failed', 'unknown']).includes(input.status)) fail('Invalid publication result.');
    text(input.evidence, 'evidence');
    if (input.status === 'succeeded') {
      text(input.receipt?.id, 'receipt.id');
      if (operation.kind === 'description') {
        if (!Object.hasOwn(input.receipt, 'description')) fail('A description receipt requires the actual remote description.');
        journal.description_baseline = descriptionHash(input.receipt.description);
      }
      if (operation.kind === 'complexity') requireComplexityReceipt(journal, operation, input.receipt);
      operation.receipt = input.receipt;
    }
    operation.status = input.status === 'not-applied' ? 'failed' : input.status;
    operation.evidence = input.evidence;
    operation.recorded_at = now;
    return { journal, result: { operation } };
  }
  fail('Unknown publication action.');
}

async function journalPathFor(root, fields) {
  if (!fields.ticket_publication || fields.ticket_publication === 'none') fail('No publication journal is configured; ticket writes are disabled.');
  const directory = runDirectory(root, fields.ticket);
  if (await realpath(directory) !== directory) fail('Publication directory must not be a symlink.');
  const name = runArtifactName(fields.ticket_publication, fields.ticket, 'ticket_publication');
  // New runs prefix artifact filenames; legacy runs retain their saved names.
  // readBoundJournal still requires the exact run ID, ticket and start time.
  const stem = `${fields.ticket}-ticket-publication-`;
  if (!(name.startsWith(stem) || name.startsWith(`miw-${stem}`)) || !name.endsWith('.json')) fail('Invalid publication journal filename.');
  const journalPath = artifactJoin(directory, name);
  if (await realpath(journalPath) !== journalPath) fail('Publication journal must not be a symlink.');
  return journalPath;
}

async function readBoundJournal(journalPath, fields) {
  const journal = validatePublication(JSON.parse(await readFile(journalPath, 'utf8')));
  if (journal.ticket !== fields.ticket || journal.workflow_start !== (fields.start_time ?? 'none') || path.basename(journalPath) !== path.basename(artifactJoin(path.dirname(journalPath), `${fields.ticket}-ticket-publication-${journal.run_id}.json`))) fail('Publication journal does not belong to this run.');
  return journal;
}

/** Dashboard projection of consent only; never exposes ticket bodies or operation payloads. */
export async function readPublicationPermission(root, fields) {
  if (!fields.ticket_publication || fields.ticket_publication === 'none') return { status: 'off' };
  try {
    const journalPath = await journalPathFor(await realpath(root), fields);
    const journal = await readBoundJournal(journalPath, fields);
    return {
      status: journal.allowed.length ? 'allowed' : 'off',
      allowed: journal.allowed, artifact_comments: journal.artifact_comments === true,
      target: journal.target,
    };
  } catch {
    return { status: 'unknown' };
  }
}

function args(argv) {
  const [action, ...rest] = argv;
  const options = {};
  for (let i = 0; i < rest.length; i += 2) {
    if (!['--root', '--state', '--input'].includes(rest[i]) || !rest[i + 1] || options[rest[i]]) fail('Expected --root, --state, and optionally --input <JSON file>.');
    options[rest[i]] = rest[i + 1];
  }
  const actions = ['init', 'consent', 'baseline', 'prepare-backup', 'prepare', 'prepare-initial-complexity', 'prepare-complexity', 'begin', 'record', 'reconcile', 'status'];
  if (!actions.includes(action) || !options['--root'] || !options['--state'] || (action !== 'status' && !options['--input'])) {
    fail(`Usage: ticket-publication.mjs ${actions.join('|')} --root <root> --state <state.md> [--input <JSON file>]`);
  }
  return { action, ...options };
}

async function checkInitialComplexity(root, { fields, audit }) {
  const accepted = audit.findIndex(row => ['context-check', 'close-the-gaps', 'spec-approval'].includes(row.from)
    && ['plan', 'lightweight'].includes(row.to));
  if (fields.jira_complexity_version !== '1' || fields.status !== 'In Progress' || accepted < 0 ||
      fields.phase !== audit[accepted].to || fields.current_activity !== 'none' ||
      audit.slice(accepted + 1).some(row => row.from !== row.to || row.note?.kind === 'activity') ||
      !sha256(fields.initial_complexity_spec_hash) || fields.initial_complexity_spec_hash !== fields.spec_hash) {
    fail('Initial Jira Complexity requires the first accepted spec checkpoint, before planning or implementation starts.');
  }
  if (hash(await readFile(await within(root, fields.spec))) !== fields.initial_complexity_spec_hash) {
    fail('The accepted spec changed before initial Jira Complexity publication.');
  }
  return { spec_hash: fields.initial_complexity_spec_hash };
}

export async function publicationCommand(options) {
  const { action } = options;
  // Lazy loading lets the renderer import the consent reader without a module cycle.
  const { parseState, generateDashboard } = await import('./render-status.mjs');
  const root = await realpath(options['--root']);
  const statePath = await realpath(artifactResolve(root, options['--state']));
  const fields = parseState(await readFile(statePath, 'utf8'), statePath).fields;
  const directory = assertRunState(root, statePath, fields.ticket);
  if (await realpath(directory) !== directory) fail('Publication directory must not be a symlink.');
  const input = options['--input'] ? JSON.parse(await readFile(artifactResolve(root, options['--input']), 'utf8')) : {};
  if (action === 'init') {
    return withLock(statePath, async () => {
      const original = await readFile(statePath, 'utf8');
      const state = parseState(original, statePath);
      const candidate = initializePublication({ ticket: state.fields.ticket, workflow_start: state.fields.start_time ?? 'none' }, input);
      const { run_id: _id, decisions, ...identity } = candidate;
      const initializationHash = descriptionHash({ ...identity, decisions: decisions.map(({ at: _at, ...decision }) => decision) });
      // Stable per-run filename also recovers a crash between journal and state writes.
      candidate.run_id = hash(`${candidate.ticket}\0${candidate.workflow_start}`).slice(0, 32);
      candidate.initialization_hash = initializationHash;
      const configured = state.fields.ticket_publication && state.fields.ticket_publication !== 'none';
      const name = `${candidate.ticket}-ticket-publication-${candidate.run_id}.json`;
      const journalPath = configured ? await journalPathFor(root, state.fields) : artifactJoin(directory, name);
      let journal, replayed = false;
      try {
        if (!(await lstat(journalPath)).isFile()) fail('Publication journal must be a regular file.');
        journal = await readBoundJournal(journalPath, state.fields);
        if (journal.initialization_hash !== initializationHash) fail('This run already has a publication journal; use consent to change its policy.');
        replayed = true;
      } catch (error) {
        if (error.code !== 'ENOENT' || configured) throw error;
        journal = candidate;
        await writeFile(journalPath, `${JSON.stringify(journal, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
      }
      const relative = `make-it-work/${candidate.ticket}/${path.basename(journalPath)}`;
      let updated = original;
      if (!configured) updated = original.replace(/(^```[^\n]*\n)([\s\S]*?)(^```)/m, (_match, begin, body, end) =>
        begin + (/^ticket_publication:/m.test(body) ? body.replace(/^ticket_publication:[^\r\n]*/m, `ticket_publication: ${relative}`) : `${body}ticket_publication: ${relative}\n`) + end);
      const id = `publication-init:${journal.run_id}`;
      if (!state.audit.some(row => row.decision?.id === id)) updated = appendAuditCell(updated, state, decisionCell({ id,
        topic: 'Ticket publication', source: 'policy', via: 'policy', choice: 'Registered the run publication journal',
        scope: 'This implementation run', reference: relative, resume: 'transparent' }), new Date().toISOString());
      parseState(updated, statePath);
      if (updated !== original) await atomicWrite(statePath, updated);
      try { await lstat(artifactJoin(directory, `${state.fields.ticket}-status.html`)); }
      catch (error) { if (error.code === 'ENOENT') return { journal: relative, mode: journal.mode, replayed }; throw error; }
      await generateDashboard(statePath); // Retry init repairs rendering without resetting consent.
      return { journal: relative, mode: journal.mode, replayed };
    });
  }
  const journalPath = await journalPathFor(root, fields);
  const lock = `${journalPath}.lock`;
  const temporary = `${journalPath}.${randomUUID()}.tmp`;
  if (action !== 'status') await writeFile(lock, '', { flag: 'wx', mode: 0o600 });
  try {
    const previous = await readBoundJournal(journalPath, fields);
    if (action === 'status') return previous;
    let complexityEvidence = null;
    const complexityKey = action === 'prepare-initial-complexity' ? INITIAL_COMPLEXITY_KEY
      : action === 'prepare-complexity' ? COMPLEXITY_KEY
      : action === 'begin' ? previous.operations.find(op => op.id === input.operation_id && op.kind === 'complexity')?.key : null;
    if (complexityKey) {
      permitted(previous, 'complexity', input.capabilities, complexityKey);
      const state = parseState(await readFile(statePath, 'utf8'), statePath);
      if (state.fields.start_time !== fields.start_time || state.fields.ticket_publication !== fields.ticket_publication) {
        fail('The workflow run changed while preparing Jira Complexity publication.');
      }
      if (complexityKey === INITIAL_COMPLEXITY_KEY) {
        complexityEvidence = await checkInitialComplexity(root, state);
      } else {
        if (state.fields.phase !== 'complete' || state.fields.status !== 'Complete') fail('Jira Complexity publication requires a completed run.');
        const { checkFinalPackage } = await import('./final-package.mjs');
        const checkedPackage = await checkFinalPackage(root, statePath, state.fields.autonomy === 'guided');
        complexityEvidence = { ...checkedPackage, preserveExisting: state.fields.jira_complexity_version === '1' };
      }
    }
    const { journal, result } = updatePublication(previous, action, input, complexityEvidence);
    await writeFile(temporary, `${JSON.stringify(journal, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    await rename(temporary, journalPath);
    if (action === 'consent') {
      const dashboard = artifactJoin(directory, `${fields.ticket}-status.html`);
      try {
        await stat(dashboard);
      } catch (error) {
        if (error.code === 'ENOENT') return result;
        throw new Error(`Ticket consent was saved, but dashboard access failed: ${error.message}`);
      }
      try {
        await generateDashboard(statePath);
      } catch (error) {
        throw new Error(`Ticket consent was saved, but dashboard refresh failed: ${error.message}`);
      }
    }
    return result;
  } finally {
    if (action !== 'status') {
      await unlink(temporary).catch(() => {});
      await unlink(lock);
    }
  }
}

if (process.argv[1] && artifactResolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  Promise.resolve().then(() => publicationCommand(args(process.argv.slice(2)))).then(
    (result) => process.stdout.write(`${JSON.stringify(result, null, 2)}\n`),
    (error) => { process.stderr.write(`ticket-publication: ${error.message}\n`); process.exitCode = 1; },
  );
}
