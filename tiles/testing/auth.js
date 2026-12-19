export function getAuth(){ return {}; }
export async function signInAnonymously(){ if((window.__failAuth||0)>0){ window.__failAuth--; throw new Error('auth/network-request-failed'); } return {user:{uid:'u'}}; }
