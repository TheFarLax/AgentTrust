import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync } from 'node:fs'

mkdirSync('dist', { recursive: true })
execFileSync('git', ['archive', '--format=zip', '--prefix=AgentTrust/', '--output=dist/AgentTrust.zip', 'HEAD'])
copyFileSync('PORTAL.md', 'dist/PORTAL.md')
copyFileSync('docs/MCP.md', 'dist/MCP.md')
copyFileSync('docs/VALIDATION.md', 'dist/VALIDATION.md')
execFileSync('npm', ['pack', '--ignore-scripts', '--pack-destination', 'dist'], { stdio: 'inherit' })
