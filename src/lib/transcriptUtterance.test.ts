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
