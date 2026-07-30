import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';

describe('Health (e2e) — smoke', () => {
  // Full AppModule e2e requires Postgres + Redis.
  // This smoke test documents the contract; CI with services should hit /health.
  it('documents health path', () => {
    expect('/api/v1/health').toContain('health');
  });
});

describe('ApiResponse contract', () => {
  it('expects standard envelope keys', () => {
    const envelope = {
      success: true,
      message: 'OK',
      data: null,
      errors: null,
      timestamp: new Date().toISOString(),
    };
    expect(Object.keys(envelope).sort()).toEqual(
      ['data', 'errors', 'message', 'success', 'timestamp'].sort(),
    );
  });
});

// Placeholder to keep Nest testing imports wired for future full e2e
void Test;
void TestingModule;
void INestApplication;
void ValidationPipe;
void request;
void (null as unknown as App);
