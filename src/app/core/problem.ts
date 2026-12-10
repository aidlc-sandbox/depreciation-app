import { HttpErrorResponse } from '@angular/common/http';

/** A failing field of a validation error (INT-006). */
export interface ProblemField {
  field: string;
  message: string;
}

/** An error response of a microservice: RFC 9457 problem details, as `error-model` writes them. */
export interface Problem {
  type: string;
  title: string;
  status: number;
  detail?: string;
  errors?: readonly ProblemField[];
}

/** The typed error a client throws for any failed call (FCO-010). */
export class ProblemError extends Error {
  constructor(readonly problem: Problem) {
    super(problem.title);
    this.name = 'ProblemError';
  }
}

/** Maps a failed HTTP call to a problem: the body when it is problem details, a generic one otherwise. */
export function toProblemError(error: unknown): ProblemError {
  if (error instanceof ProblemError) return error;
  if (error instanceof HttpErrorResponse && isProblem(error.error)) return new ProblemError(error.error);
  const status = error instanceof HttpErrorResponse ? error.status : 0;
  return new ProblemError({
    type: 'about:blank',
    title:
      status === 0
        ? $localize`:@@core.problem.unreachable:The service cannot be reached. Try again later.`
        : $localize`:@@core.problem.unexpected:Something went wrong. Try again later.`,
    status,
  });
}

function isProblem(body: unknown): body is Problem {
  if (typeof body !== 'object' || body === null) return false;
  const candidate = body as Record<string, unknown>;
  return typeof candidate['title'] === 'string' && typeof candidate['status'] === 'number';
}
