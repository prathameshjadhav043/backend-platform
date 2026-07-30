import { createApiResponse } from './api-response.dto';

describe('createApiResponse', () => {
  it('wraps successful payloads', () => {
    const result = createApiResponse({
      data: { id: '1' },
      message: 'Created',
    });

    expect(result.success).toBe(true);
    expect(result.message).toBe('Created');
    expect(result.data).toEqual({ id: '1' });
    expect(result.errors).toBeNull();
    expect(typeof result.timestamp).toBe('string');
  });

  it('wraps error payloads', () => {
    const result = createApiResponse({
      success: false,
      message: 'Validation failed',
      errors: [{ field: 'email', message: 'required' }],
    });

    expect(result.success).toBe(false);
    expect(result.data).toBeNull();
    expect(result.errors).toHaveLength(1);
  });
});
