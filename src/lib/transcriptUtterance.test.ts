import assert from 'node:assert/strict';
import test from 'node:test';
import { appendTranscriptSegment } from './transcriptUtterance';

test('joins separate finalized speech chunks', () => {
  assert.equal(
    appendTranscriptSegment('You are the DevOps engineer', 'responsible for production service.'),
    'You are the DevOps engineer responsible for production service.'
  );
});

test('removes repeated words at segment boundaries', () => {
  assert.equal(
    appendTranscriptSegment('AWS targets are unhealthy', 'targets are unhealthy and instances are running'),
    'AWS targets are unhealthy and instances are running'
  );
});

test('keeps a repeated segment from duplicating an utterance', () => {
  assert.equal(
    appendTranscriptSegment('The previous version was working correctly.', 'The previous version was working correctly.'),
    'The previous version was working correctly.'
  );
});

test('assembles a long incident scenario across recognition turn boundaries', () => {
  const segments = [
    'You are a DevOps engineer responsible for a production environment.',
    'A new application version was deployed five minutes ago. The CI/CD pipeline completed successfully, but now users are receiving 502 Bad Gateway errors.',
    'AWS ALB targets are unhealthy. EC2 instances are running, with CPU utilization at 25%.',
    'The previous version was working correctly. The business team is asking for an immediate resolution.',
    'Walk me through how you would handle this incident, from your first action to restoring service. When would you decide to roll back?'
  ];

  const transcript = segments.reduce(appendTranscriptSegment, '');

  assert.equal(transcript, segments.join(' '));
});
