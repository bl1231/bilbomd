import { cpSync } from 'node:fs'

// Preserve the source tree for templates, JSON and other assets alongside tsc output.
cpSync('src', process.argv[2], {
  recursive: true,
  filter: (source) => !/\.tsx?$/.test(source)
})
