export async function getMockResponse(
  message: string
): Promise<string> {
  // Simulate APPA thinking
  await new Promise((resolve) => setTimeout(resolve, 1000));

  return `You said:

"${message}"

This is a simulated APPA response.

The real APPA backend will replace this service during the next milestone.`;
}