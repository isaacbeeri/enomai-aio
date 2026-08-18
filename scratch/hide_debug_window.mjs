import fs from 'fs';

const filePath = 'c:/Users/isaac/OneDrive/Private 2019 onwards/bd/my AI/GEO OptiQA/antigravity AIO/geo-optiqa/src/App.jsx';
let content = fs.readFileSync(filePath, 'utf8');

const target = `            {/* Live Debug Cockpit Floating Widget */}
            <div className="fixed bottom-4 right-4 z-50 font-mono text-xs shadow-2xl">`;

const replacement = `            {/* Live Debug Cockpit Floating Widget (Admins Only) */}
            {isAdminUser(user) && (
              <div className="fixed bottom-4 right-4 z-50 font-mono text-xs shadow-2xl">`;

const targetEnd = `              </div>
            )}
          </div>
        </DebugContext.Provider>`;

// Wait, the end of the widget has "</div>" (line 612).
// We need to match:
const originalEndBlock = `            </div>
          </DebugContext.Provider>`;

const replacementEndBlock = `            </div>
            )}
          </DebugContext.Provider>`;

if (content.includes(target) && content.includes(originalEndBlock)) {
  content = content.replace(target, replacement);
  content = content.replace(originalEndBlock, replacementEndBlock);
  fs.writeFileSync(filePath, content, 'utf8');
  console.log('Successfully restricted debug window to admin users only in OneDrive');
} else {
  // Let's do a CRLF-safe replacement if target has newlines
  const lines = content.split('\r\n');
  const targetIndex = lines.findIndex(l => l.includes("{/* Live Debug Cockpit Floating Widget */}"));
  const endIndex = lines.findIndex(l => l.includes("</DebugContext.Provider>"));
  
  if (targetIndex !== -1 && endIndex !== -1) {
    lines[targetIndex] = `            {/* Live Debug Cockpit Floating Widget (Admins Only) */}\r\n            {isAdminUser(user) && (`;
    lines[endIndex - 1] = `            </div>\r\n            )}`;
    fs.writeFileSync(filePath, lines.join('\r\n'), 'utf8');
    console.log('Successfully updated App.jsx via line index replacement');
  } else {
    console.error('Target Debug block not found in App.jsx');
  }
}
