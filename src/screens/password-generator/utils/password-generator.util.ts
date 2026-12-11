export interface IPasswordOptions {
  lowerCase: boolean;
  upperCase: boolean;
  numbers: boolean;
  symbols: boolean;
}

export function generatePassword(passwordLength: number, options: IPasswordOptions): string {
  const { lowerCase, upperCase, numbers, symbols } = options;
  const enabledPools : string[] = [];

  const uppercaseChars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const lowercaseChars = 'abcdefghijklmnopqrstuvwxyz';
  const specialChars = '!@#$%^&*()_+-=[]{}|;:,.<>?';
  const digitsChars = '0123456789';

  if (upperCase)  enabledPools.push(uppercaseChars);
  if (lowerCase) enabledPools.push(lowercaseChars);
  if (numbers) enabledPools.push(digitsChars);
  if (symbols)  enabledPools.push(specialChars);

  if (enabledPools.length === 0) {
    throw new Error('Please select at least one character type');
  }
    if(!Number.isInteger(passwordLength)|| passwordLength < enabledPools.length){
        throw new Error (`Password length must be at least ${enabledPools.length} for the selected character types`)
    }

  return createPassword(enabledPools, passwordLength);
}
function getSecureRandomInt(max: number): number{
    const webCrypto = (globalThis as {crypto?: {getRandomValues?: (a: Uint32Array)=> Uint32Array}}).crypto;
    if(!webCrypto?.getRandomValues){
        throw new Error ("Cryptographically secure random generator is unavailable")
    }
    const buffer = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / max) * max;
    let value = 0;
    do{
        webCrypto.getRandomValues(buffer);
        value = buffer[0];
    }while (value >= limit);
    return value % max;
}

function createPassword(enabledPools: string[], passwordLength: number): string {
    const combinedPool = enabledPools.join('');
    const chars = enabledPools.map(pool => pool.charAt(getSecureRandomInt(pool.length)))
    for(let i = enabledPools.length; i < passwordLength; i ++){
        chars.push(combinedPool.charAt(getSecureRandomInt(combinedPool.length)))
    }
    for (let i = chars.length - 1; i> 0; i--){
        const j = getSecureRandomInt(i+1);
        [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return chars.join('');
}

export function calculatePasswordStrength(password: string): string {
  let score =  0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[a-z]/.test(password)) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  if (score < 3) return 'Weak';
  if (score < 5) return 'Medium';
  return 'Strong';
}

/**
 * Maps a `calculatePasswordStrength` label to a 0–3 meter level for the
 * shared StrengthMeter widget.
 */
export function getPasswordStrengthLevel(strength: string): number {
  if (strength === 'Weak') return 1;
  if (strength === 'Medium') return 2;
  if (strength === 'Strong') return 3;
  return 0;
}
