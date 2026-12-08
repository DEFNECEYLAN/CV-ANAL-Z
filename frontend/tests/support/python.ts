import path from "node:path";

// Use the same interpreter for the API server and all database fixtures.
export const backendPython=process.env.TEST_PYTHON||path.resolve(
  "../backend/.venv",process.platform==="win32"?"Scripts/python.exe":"bin/python",
);
