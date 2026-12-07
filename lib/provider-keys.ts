export function providerKey(request: Request, name: "twelveData" | "nvidia") {
  const header = name === "twelveData" ? "x-twelve-data-key" : "x-nvidia-api-key";
  const fromRequest = request.headers.get(header)?.trim();
  const fromEnvironment = name === "twelveData" ? process.env.TWELVE_DATA_API_KEY : process.env.NVIDIA_API_KEY;
  const value = fromRequest || fromEnvironment || "";
  if (value.length > 500 || /[\r\n]/.test(value)) return "";
  return value;
}
