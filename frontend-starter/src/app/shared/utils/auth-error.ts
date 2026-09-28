export function extractApiErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'error' in error &&
    typeof (error as { error?: unknown }).error === 'object' &&
    (error as { error?: { message?: string } }).error !== null &&
    'message' in (error as { error?: { message?: string } }).error!
  ) {
    const message = (error as { error?: { message?: string } }).error?.message;
    if (typeof message === 'string' && message.trim().length > 0) {
      return message;
    }
  }

  return fallback;
}
