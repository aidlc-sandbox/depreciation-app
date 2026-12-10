import { HttpErrorResponse } from '@angular/common/http';

import { ProblemError, toProblemError } from './problem';

describe('toProblemError', () => {
  it('keeps the problem details of the response', () => {
    const problem = { type: 'https://errors.northwindlending.com/validation', title: 'Invalid request', status: 400 };
    const error = toProblemError(new HttpErrorResponse({ status: 400, error: problem }));
    expect(error).toBeInstanceOf(ProblemError);
    expect(error.problem).toEqual(problem);
    expect(error.message).toBe('Invalid request');
    expect(toProblemError(error)).toBe(error);
  });

  it('gives a generic problem for any other failure', () => {
    expect(toProblemError(new HttpErrorResponse({ status: 0 })).problem.title).toBe(
      'The service cannot be reached. Try again later.',
    );
    expect(toProblemError(new HttpErrorResponse({ status: 502, error: 'Bad gateway' })).problem).toEqual({
      type: 'about:blank',
      title: 'Something went wrong. Try again later.',
      status: 502,
    });
    expect(toProblemError(new Error('boom')).problem.status).toBe(0);
  });
});
