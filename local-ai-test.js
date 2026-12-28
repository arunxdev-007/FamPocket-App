// local-ai-test.js

import assert from 'node:assert/strict';

/**
 * Sums an array of numbers.
 * @param {number[]} numbers - Array of numbers to sum.
 * @returns {number} The sum of the numbers.
 */
function calculateTotal(numbers) {
  return numbers.reduce((sum, num) => sum + num, 0);
}

// Test cases
console.log('Running tests...');

try {
  // Test 1: Basic sum
  assert.strictEqual(calculateTotal([1, 2, 3]), 6, 'Test 1 failed');
  console.log('Test 1 passed');

  // Test 2: Empty array
  assert.strictEqual(calculateTotal([]), 0, 'Test 2 failed');
  console.log('Test 2 passed');

  // Test 3: Negative numbers
  assert.strictEqual(calculateTotal([-1, -2, -3]), -6, 'Test 3 failed');
  console.log('Test 3 passed');

  console.log('All tests passed!');
} catch (error) {
  console.error('Test failed:', error.message);
  process.exit(1);
}