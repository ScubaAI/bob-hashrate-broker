const fs = require('fs');
const path = require('path');

function getTree(dir, prefix = '') {
    let output = '';
    const files = fs.readdirSync(dir).filter(f => !['node_modules', '.git', '.next', '.vercel', 'dist', 'out'].includes(f));
    files.forEach((file, i) => {
        const isLast = i === files.length - 1;
        const marker = isLast ? '\\--- ' : '+--- ';
        output += prefix + marker + file + '\n';
        const fullPath = path.join(dir, file);
        if (fs.statSync(fullPath).isDirectory()) {
            const newPrefix = prefix + (isLast ? '    ' : '|   ');
            output += getTree(fullPath, newPrefix);
        }
    });
    return output;
}
const result = getTree(process.cwd());
fs.writeFileSync('tree_output.txt', result);
