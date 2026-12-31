/** What the server surely refuses is not sent. */
export const isEmail = (value: string) => /^\S+@\S+\.\S+$/.test(value.trim());

/** As the server counts: by characters, not by the halves of an emoji */
export const isLongEnough = (password: string) => Array.from(password).length >= 8;
