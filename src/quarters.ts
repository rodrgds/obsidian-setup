export function quarterAt(date: Date, offset = 0): string {
  const start = new Date(date.getFullYear(), (Math.floor(date.getMonth() / 3) + offset) * 3, 1);
  return start.getFullYear() + "-Q" + (1 + start.getMonth() / 3);
}

export interface Goal {
  line: number;
  source: string;
  text: string;
  done: boolean;
}

export function readGoals(markdown: string): Goal[] {
  const goals: Goal[] = [];
  let fence = "";
  markdown.split("\n").forEach((raw, line) => {
    const trimmed = raw.trim();
    if (line === 0 && trimmed === "---") {
      fence = "---";
    } else if (fence) {
      if (trimmed === fence || (fence !== "---" && trimmed.startsWith(fence) &&
        /^(`+|~+)$/.test(trimmed))) fence = "";
    } else {
      const opening = /^(`{3,}|~{3,})/.exec(trimmed);
      if (opening) fence = opening[1];
      const match = /^ {0,3}[-*+] \[([ xX])\]\s+(.+)/.exec(raw);
      if (match) goals.push({ line, source: markdown, text: match[2].trim(), done: match[1] !== " " });
    }
  });
  return goals;
}

export function toggleGoal(markdown: string, goal: Goal): string {
  const lines = markdown.split("\n");
  if (markdown !== goal.source) throw new Error("Goal changed");
  lines[goal.line] = lines[goal.line].replace(/\[[ xX]\]/, goal.done ? "[ ]" : "[x]");
  return lines.join("\n");
}

export function appendGoal(markdown: string, text: string): string {
  const end = markdown.includes("\r\n") ? "\r\n" : "\n";
  const prefix = markdown && !markdown.endsWith("\n") ? end : "";
  return markdown + prefix + "- [ ] " + text.trim().replace(/[\r\n]+/g, " ") + end;
}
