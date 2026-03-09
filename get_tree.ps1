$output = @()
function get-tree($path, $prefix) {
    if ((Split-Path $path -Leaf) -match 'node_modules|\.git|\.next|\.vercel|dist|out') { return }
    $items = Get-ChildItem -Path $path
    for ($i = 0; $i -lt $items.Count; $i++) {
        $item = $items[$i]
        $isLast = $i -eq ($items.Count - 1)
        $marker = if ($isLast) { "\--- " } else { "+--- " }
        $output += "$prefix$marker$($item.Name)"
        if ($item.PSIsContainer) {
            $newPrefix = $prefix + (if ($isLast) { "    " } else { "|   " })
            get-tree $item.FullName $newPrefix
        }
    }
}
get-tree 'c:\Users\PAV\Desktop\Produccion\bob-minero\bob-hashrate-broker' ''
$output | Out-File .\tree_output.txt -Encoding UTF8
