# Optional VHS script to auto-render a crisp terminal demo GIF:
#   brew install vhs
#   vhs docs/assets/cli-demo.tape
Output docs/assets/cli-demo.gif

Set Shell "zsh"
Set FontSize 15
Set Width 1100
Set Height 620
Set Theme "TokyoNight"
Set Padding 20

Type "# 1. Check Nexus Kit health & Spec Status Board"
Enter
Sleep 400ms
Type "node create-nexus-kit/bin/index.js board"
Enter
Sleep 2.5s

Type "# 2. Simulate an AI trying to edit guarded code without an Approved spec"
Enter
Sleep 400ms
Type `echo '{"hook_event_name":"PreToolUse","tool_name":"Write","tool_input":{"file_path":"src/vibe.ts"}}' | node create-nexus-kit/bin/index.js hook-gate --harness claude`
Enter
Sleep 3.5s
