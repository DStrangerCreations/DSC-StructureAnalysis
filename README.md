# DSC StructureAnalysis

Structure analysis of code, without AI. Paste code or pick a file, and the page shows:

- functions, methods, classes and top-level variables
- imports, with a link to their documentation (npm, Node, PyPI, Python stdlib)
- a call graph (which function calls which)
- comments, line counts and complexity per function
- an export to JSON

Everything runs in the browser. Nothing is sent to a server.

Supported languages: JavaScript, TypeScript and Python. Other languages show line statistics only.

## Usage

Put `index.html` and `analyzer.js` in the same folder and open `index.html` in a browser.

## Structure

- `analyzer.js`: the analysis engine. JavaScript/TypeScript via a custom tokenizer, Python via indentation. No external libraries.
- `index.html`: the interface, including its styling.

## Limitations

- Calls are matched by name within a single file.
- Complexity is an estimate: 1 + the number of decision points (if, for, while, case, catch, `&&`, `||`, `??`, `?:`).
- Nested functions count toward the complexity of their enclosing function.
- JSX text containing apostrophes can confuse the tokenizer.
