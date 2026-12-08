// Presentation only: callers supply facts already used by the report and workflow.
export function reportOpening({ purpose, outcome, matters, action, limitations }) {
  const list = values => values.map(value => `- ${value}`).join('\n');
  return (purpose ? `${purpose}\n\n` : '') + `**Outcome:** ${outcome}\n\n**What matters:**\n\n${list(matters)}\n\n` +
    `**Your next action:** ${action}\n\n**Verification and limitations:**\n\n${list(limitations)}\n`;
}
