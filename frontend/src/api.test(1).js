import { describe, it, expect } from 'vitest';
import { apiBase } from './api.js';

describe('apiBase', () => {
  it('usa VITE_API_URL y elimina la barra final', () => {
    expect(apiBase({ VITE_API_URL: 'https://api.example.com/', PROD: true })).toBe('https://api.example.com');
  });
  it('falla si la variable no está definida', () => {
    expect(() => apiBase({})).toThrow(/VITE_API_URL/);
  });
  it('exige https en producción', () => {
    expect(() => apiBase({ VITE_API_URL: 'http://api.example.com', PROD: true })).toThrow(/https/);
  });
  it('permite http en desarrollo local', () => {
    expect(apiBase({ VITE_API_URL: 'http://localhost:3000', PROD: false })).toBe('http://localhost:3000');
  });
});
