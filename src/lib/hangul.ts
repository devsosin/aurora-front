/** What the final consonants (U+11A8 and on) are typed as */
const FINALS =
  'ㄱ,ㄲ,ㄱㅅ,ㄴ,ㄴㅈ,ㄴㅎ,ㄷ,ㄹ,ㄹㄱ,ㄹㅁ,ㄹㅂ,ㄹㅅ,ㄹㅌ,ㄹㅍ,ㄹㅎ,ㅁ,ㅂ,ㅂㅅ,ㅅ,ㅆ,ㅇ,ㅈ,ㅊ,ㅋ,ㅌ,ㅍ,ㅎ'.split(
    ',',
  );

/** The letters in the order of typing: "샄" is "사" and the start of "카". */
const letters = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/[\u11a8-\u11c2]/g, (final) => FINALS[final.charCodeAt(0) - 0x11a8] ?? '')
    .normalize('NFKD')
    .replace(/\s/g, '')
    .toLowerCase();

/** Whether a name has what was typed so far, also within a syllable that is not finished. */
export const hasTyped = (name: string, typed: string) => letters(name).includes(letters(typed));
