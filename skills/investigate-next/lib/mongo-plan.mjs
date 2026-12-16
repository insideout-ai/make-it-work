// Turns mongo-query's arguments into a validated, read-only plan. Everything the
// driver will receive passes a guard here; bin/mongo-query.mjs only executes the plan.
import { BSON } from 'mongodb';
import {
  GuardError, assertAllowedCollection, assertPlainSort, assertReadOnlyFilter, assertReadOnlyPipeline,
} from './guards.mjs';

const { EJSON } = BSON;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 500;

function parseJson(raw, label) {
  try {
    return JSON.parse(raw);
  } catch (err) {
    throw new GuardError(`${label} is not valid JSON: ${err.message}`);
  }
}

/**
 * Returns one of:
 *   { mode: 'count', collection, filter }
 *   { mode: 'find', collection, filter, sort, project, limit }
 *   { mode: 'aggregate', collection, pipeline, limit }
 * Filters and pipelines are guarded as plain JSON, then handed on in extended-JSON form
 * (so {"_id":{"$oid":"..."}} works).
 */
export function planMongoQuery({ collection, filterRaw = '{}', agg, sort, project, limit, count = false }) {
  assertAllowedCollection(collection);
  const parsed_limit = Number.parseInt(limit ?? '', 10);
  const clamped = Math.min(Math.max(Number.isNaN(parsed_limit) ? DEFAULT_LIMIT : parsed_limit, 1), MAX_LIMIT);

  if (agg !== undefined) {
    if (count) throw new GuardError('--count cannot be combined with --agg: put a $count stage in the pipeline');
    assertReadOnlyPipeline(parseJson(agg, '--agg'));
    return { mode: 'aggregate', collection, pipeline: EJSON.parse(agg), limit: clamped };
  }

  assertReadOnlyFilter(parseJson(filterRaw, 'filter'));
  const filter = EJSON.parse(filterRaw);
  if (count) return { mode: 'count', collection, filter };

  const sort_doc = sort === undefined ? {} : parseJson(sort, '--sort');
  assertPlainSort(sort_doc);
  const project_doc = project === undefined ? {} : parseJson(project, '--project');
  assertReadOnlyFilter(project_doc);
  return { mode: 'find', collection, filter, sort: sort_doc, project: project_doc, limit: clamped };
}
