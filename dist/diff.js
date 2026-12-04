                             
              
                   
                
 

                    
                                             
              
                 
                
 

                        
                  
                                                
                   
 

export function parseChangedFiles(output        )               {
  const parts = output.split('\0')
  const entries               = []
  for (let i = 0; i < parts.length && parts[i];) {
    const status = parts[i++]
    const first = parts[i++]
    if (/^[RC]/.test(status)) {
      entries.push({ status, previous: first, path: parts[i++] })
    } else {
      entries.push({ status, path: first })
    }
  }
  return entries
}

export function parsePatch(file            , output        )        {
  const patch        = { file, hunks: [], summary: [] }
  let hunk                                    
  let before = 0
  let after = 0
  for (const line of output.replace(/\n$/, '').split('\n')) {
    const header = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line)
    if (header) {
      hunk = { header: line, lines: [] }
      patch.hunks.push(hunk)
      before = Number(header[1])
      after = Number(header[2])
    } else if (!hunk || line.startsWith('diff --git ')) {
      hunk = undefined
      if (/^(Binary files|old mode|new mode|similarity index|rename (?:from|to) )/.test(line)) patch.summary.push(line)
    } else if (line.startsWith('+')) {
      hunk.lines.push({ kind: 'add', after: after++, text: line.slice(1) })
    } else if (line.startsWith('-')) {
      hunk.lines.push({ kind: 'remove', before: before++, text: line.slice(1) })
    } else if (line.startsWith(' ')) {
      hunk.lines.push({ kind: 'context', before: before++, after: after++, text: line.slice(1) })
    } else if (line.startsWith('\\')) {
      hunk.lines.push({ kind: 'note', text: line })
    }
  }
  return patch
}
