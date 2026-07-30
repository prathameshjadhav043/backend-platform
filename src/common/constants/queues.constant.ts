export const QUEUES = {
  EMAIL: 'email',
  NOTIFICATIONS: 'notifications',
  IMAGE_PROCESSING: 'image-processing',
  CLEANUP: 'cleanup',
  SCHEDULED: 'scheduled',
} as const;

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];

export const ALL_QUEUES: QueueName[] = Object.values(QUEUES);
