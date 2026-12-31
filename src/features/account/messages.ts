// The texts for the answers of the server: the table in docs/plans/login.md. Its `message` is never
// shown.
import { ApiError } from '../../lib/api/client';
import { NoStorageError } from '../../lib/session';

/** Where a text belongs: to one of the fields, or to the whole form */
export type Field = 'email' | 'password' | 'current' | 'code' | 'age' | 'consent' | 'form';

export interface Problem {
  field: Field;
  text: string;
}

export const WRONG_PASSWORD = '비밀번호가 맞지 않아요.';
export const BAD_EMAIL = '이메일 주소를 다시 확인해 주세요.';
export const SHORT_PASSWORD = '비밀번호는 8자 이상으로 정해 주세요.';
export const NO_AGE = '만 14세 이상이면 체크해 주세요.';
export const NO_CODE = '코드 6자리를 입력해 주세요.';
const EXPIRED = '이 코드는 더 쓸 수 없어요. 새 코드를 받아 주세요.';
export const OFFLINE = '인터넷에 연결할 수 없어요. 연결을 확인하고 다시 시도해 주세요.';
export const LOGGED_OUT = '로그인이 풀렸어요. 일정은 이 기기에 그대로 있어요.';
/** Said once when the server ends the login, and under the list of trips until the next one */
export const LOGIN_ENDED =
  '로그인이 풀렸어요. 일정은 이 기기에 저장해 두고, 다시 로그인하면 계정에도 저장해요.';
export const LOGIN_ENDED_UNKEPT =
  '로그인이 풀렸어요. 이 기기의 저장 공간이 모자라 방금 바꾼 내용은 저장하지 못했어요.';
const LATER = '문제가 생겼어요. 잠시 뒤에 다시 시도해 주세요.';

const TEXTS: Partial<Record<string, [Field, string]>> = {
  INVALID_EMAIL: ['email', BAD_EMAIL],
  PASSWORD_TOO_SHORT: ['password', SHORT_PASSWORD],
  PASSWORD_TOO_LONG: ['password', '비밀번호가 너무 길어요. 조금 줄여 주세요.'],
  OLD_CONSENT_TEXT: ['consent', '동의 문구가 바뀌었어요. 새 문구를 확인하고 다시 골라 주세요.'],
  SIGNUP_CLOSED: ['form', '지금은 가입할 수 없어요. 일정은 로그인하지 않아도 이 기기에 저장돼요.'],
  MAIL_CLOSED: ['form', '지금은 메일을 보낼 수 없어요. sosincomp@gmail.com 으로 알려 주세요.'],
  MAIL_FAILED: ['form', '메일을 보내지 못했어요. 1분쯤 뒤에 다시 시도해 주세요.'],
  MAIL_LIMIT: ['form', '오늘은 메일을 더 보낼 수 없어요. 내일 다시 시도해 주세요.'],
  CODE_EXPIRED: ['code', EXPIRED],
  EMAIL_TAKEN: ['code', '이미 가입한 이메일이에요. 로그인해 주세요.'],
  WRONG_LOGIN: ['password', '이메일이나 비밀번호가 맞지 않아요.'],
  WRONG_PASSWORD: ['current', WRONG_PASSWORD],
  EMAIL_NOT_VERIFIED: [
    'form',
    "먼저 이메일을 확인해야 해요. '비밀번호 재설정' 에서 코드를 받아 주세요.",
  ],
  UNAUTHORIZED: ['form', LOGGED_OUT],
};

export function problemOf(error: unknown): Problem {
  if (error instanceof NoStorageError) {
    return { field: 'form', text: '브라우저가 저장을 막고 있어 로그인할 수 없어요.' };
  }
  if (!(error instanceof ApiError)) return { field: 'form', text: LATER };
  if (error.status === 0) {
    return { field: 'form', text: OFFLINE };
  }
  if (error.code === 'WRONG_CODE') {
    const left = error.triesLeft;
    if (left === 0) return { field: 'code', text: EXPIRED };
    const more = left === null ? '' : ` ${left}번 더 입력할 수 있어요.`;
    return { field: 'code', text: `코드가 맞지 않아요.${more}` };
  }
  if (error.status === 429 && error.retryAfter !== null) {
    return {
      field: 'form',
      text: `여러 번 시도해서 잠시 막혔어요. ${waitOf(error.retryAfter)} 뒤에 다시 시도해 주세요.`,
    };
  }
  const [field, text] = TEXTS[error.code] ?? ['form', LATER];
  return { field, text };
}

function waitOf(seconds: number) {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return minutes < 60 ? `${minutes}분` : `${Math.ceil(minutes / 60)}시간`;
}
