export interface IPasswordHasher {
    hash(password: string): string;
    verify(plainText: string, storedValue: string): boolean;
    isHashed(value: string): boolean;
}
