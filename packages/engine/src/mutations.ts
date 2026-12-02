export function mutationActive(name: string): boolean {
  return process.env.INQUEST_MUTATION === name;
}
