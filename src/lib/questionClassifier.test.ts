import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyTranscript } from './questionClassifier';

test('does not classify a scenario setup as a question before the prompt is spoken', () => {
  const setup = 'Okay, so you are a DevOps engineer responsible for production. A new version was deployed and users are receiving 502 errors.';

  assert.equal(classifyTranscript(setup).isQuestion, false);
});

test('recognizes a scenario question whose prompt follows its setup without punctuation', () => {
  const completeScenario = [
    'You are the DevOps engineer responsible for a production environment.',
    'A new application version was deployed five minutes ago. The CI/CD pipeline completed successfully, but now users are receiving 502 Bad Gateway errors.',
    'AWS ALB targets are unhealthy. EC2 instances are running, with CPU utilization at 25%.',
    'The previous version was working correctly. The business team is asking for an immediate resolution.',
    'Walk me through how you would handle this incident, from your first action to restoring service. When would you decide to roll back'
  ].join(' ');

  const result = classifyTranscript(completeScenario);
  assert.equal(result.isQuestion, true);
  assert.equal(result.category, 'technical');
});
