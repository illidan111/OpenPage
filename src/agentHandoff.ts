import instructions from '../docs/PROJECT_AGENTS.md?raw'
import format from '../docs/FORMAT.md?raw'
import schema from '../public/project.schema.json?raw'

export const agentMetadata = {
  'AGENTS.md': instructions,
  'FORMAT.md': format
    .replace('[`public/project.schema.json`](../public/project.schema.json)', '[`project.schema.json`](project.schema.json)')
    .replace('The implementation defines byte/count limits in `src/model.ts`:', 'OpenPage enforces these byte and count limits:')
    .replace('Image dimensions are checked in `src/validate.ts`:', 'Image dimensions are also checked:')
    .replace('Validate the document with the repository\'s validation command. Include asset checks when validating a complete bundle.', 'Check the document against project.schema.json if a JSON Schema tool is available. Import the ZIP in OpenPage for additional semantic and resource checks. The source CLI is optional if you have the source checkout.')
    .replace('See the root `AGENTS.md` for the agent workflow.', 'See [AGENTS.md](AGENTS.md) for the agent workflow.'),
  'project.schema.json': schema,
}

export const agentPrompt = [
  'Edit the OpenPage project in the attached ZIP.',
  '',
  'Read AGENTS.md, FORMAT.md, project.schema.json, and DESIGN.md. Make these requested changes to site.json:',
  '',
  '[Describe the content, section, or theme changes you want here.]',
  '',
  'Use only the supported sections and settings. Preserve the version, existing IDs, and referenced resources unless I request a replacement. Keep image files under assets/. Do not add HTML, scripts, or arbitrary CSS.',
  '',
  'Check the JSON against project.schema.json if a validator is available. Return a ZIP with site.json at the root, the referenced assets/ files, and the instruction files. Importing the ZIP in OpenPage checks the resource files, links, and references as well as the schema. If you cannot reimport it yourself, say so.',
  '',
  'Summarize the edits and any validation you ran.',
].join('\n')
