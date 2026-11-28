/**
 * Which Claude logins moved since the last look, by their mark (`readLoginMark`: the keychain
 * item's attributes and the credentials file's mtime, never the secret). A login's first look
 * only learns its mark. A token refresh moves it too; reading the account again then costs one
 * probe, which upstream runs every five minutes anyway.
 */
export interface LoginMarks<L> {
  /** The keys of the logins whose mark moved since the last look. */
  readonly moved: (logins: ReadonlyMap<string, L>) => Promise<ReadonlyArray<string>>;
}

export function watchLoginMarks<L>(mark: (login: L) => Promise<string>): LoginMarks<L> {
  const seen = new Map<string, string>();
  return {
    moved: async (logins) => {
      const moved: Array<string> = [];
      for (const [key, login] of logins) {
        const next = await mark(login);
        const last = seen.get(key);
        seen.set(key, next);
        if (last !== undefined && last !== next) moved.push(key);
      }
      for (const key of seen.keys()) if (!logins.has(key)) seen.delete(key);
      return moved;
    },
  };
}
