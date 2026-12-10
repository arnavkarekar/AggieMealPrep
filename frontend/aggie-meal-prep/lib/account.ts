/**
 * Deleting an account, properly.
 *
 * More → Delete account used to clear the AsyncStorage cache and return to
 * login. Nothing left the device: the Firebase account still existed, so
 * signing back in produced a working account, and after the API landed the
 * server still held every row. A delete that leaves the data where it is is
 * the worst kind of bug, because the user believes it worked.
 *
 * `DELETE /api/auth/account` deletes the Firebase user first and then cascades
 * the server rows, and it refuses a token whose sign-in is more than five
 * minutes old — a destructive, irreversible action should not ride on a session
 * that has been sitting in someone's pocket since last week.
 */

import { api, ApiError, clearAuthTokenCache } from '@/lib/api';
import { reauthenticateWithPassword } from '@/lib/firebase';

export type DeleteOutcome =
  | { status: 'deleted' }
  /** The server wants a fresh sign-in before it will do this. */
  | { status: 'reauth_required'; message: string }
  | { status: 'failed'; message: string };

export async function deleteAccountEverywhere(): Promise<DeleteOutcome> {
  try {
    await api.delete<void>('/api/auth/account');
    clearAuthTokenCache();
    return { status: 'deleted' };
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.code === 'reauth_required' || error.status === 403) {
        return { status: 'reauth_required', message: error.message };
      }
      return { status: 'failed', message: error.message };
    }
    return { status: 'failed', message: 'Could not reach the server. Try again.' };
  }
}

/**
 * Prove it is really them, then delete.
 *
 * Only the password path is handled here. An account that signed in with
 * Google or Apple has to re-run that provider's flow, which lives in a hook and
 * therefore belongs to the screen holding the button, not to this module.
 */
export async function deleteAccountWithPassword(password: string): Promise<DeleteOutcome> {
  try {
    await reauthenticateWithPassword(password);
  } catch (error) {
    return {
      status: 'failed',
      message:
        error instanceof Error ? error.message : 'That password was not accepted. Try again.',
    };
  }
  return deleteAccountEverywhere();
}
