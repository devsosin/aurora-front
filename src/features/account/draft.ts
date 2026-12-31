// What was typed stays from one screen of the login to the next, and across a look at the two
// texts. Only as long as the page, and never a password.
const EMPTY = { email: '', age: false, ad: false };
let values = { ...EMPTY };

export const draft = {
  get: () => values,
  set: (next: Partial<typeof EMPTY>) => {
    values = { ...values, ...next };
  },
  clear: () => {
    values = { ...EMPTY };
  },
};
