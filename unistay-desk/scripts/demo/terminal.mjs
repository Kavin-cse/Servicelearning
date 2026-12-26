export function hiddenPrompt(label) {
  if (!process.stdin.isTTY || !process.stdout.isTTY)
    throw new Error(
      "Use an interactive terminal. Credentials must not be piped or logged.",
    );
  return new Promise((resolve, reject) => {
    process.stdout.write(label);
    let value = "";
    process.stdin.setRawMode(true);
    process.stdin.resume();
    function done(error) {
      process.stdin.off("data", onData);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write("\n");
      if (error) reject(error);
      else resolve(value);
    }
    function onData(bytes) {
      for (const character of bytes.toString("utf8")) {
        if (character === "\u0003") {
          done(new Error("Cancelled."));
          return;
        }
        if (character === "\r" || character === "\n") {
          done();
          return;
        }
        if (character === "\u007f" || character === "\b")
          value = value.slice(0, -1);
        else if (character >= " ") value += character;
      }
    }
    process.stdin.on("data", onData);
  });
}
