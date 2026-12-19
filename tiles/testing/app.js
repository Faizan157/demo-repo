let made=0; export function initializeApp(c){ if(made++) throw new Error('duplicate-app'); return {c}; }
