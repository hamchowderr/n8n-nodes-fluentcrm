import type { INode } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import {
	failureInSuccess,
	fluentApiError,
	validationMessages,
} from '../nodes/Fluentcrm/shared/errors';

const node: INode = {
	id: 'node-1',
	name: 'FluentCRM',
	type: 'n8n-nodes-fluentcrm.fluentcrm',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

describe('fluentApiError', () => {
	it('maps 401 to a credential message', () => {
		const error = fluentApiError(node, 401, { message: 'Sorry' }, { itemIndex: 2 });
		expect(error.message).toContain('[item 2]');
		expect(error.description).toBeTruthy();
	});

	it('maps a missing Pro route to the Pro message', () => {
		const error = fluentApiError(node, 404, { code: 'rest_no_route' }, { pro: true });
		expect(error.message).toContain('FluentCRM Pro');
	});

	it('adds the operation hint to a 500', () => {
		const error = fluentApiError(
			node,
			500,
			{ code: 'plugin_exception' },
			{ hint: 'Abandoned cart tracking must be on.' },
		);
		expect(error.message).toContain('HTTP 500');
		expect(error.description).toContain('Abandoned cart tracking must be on.');
	});

	it('points a 403 on a module route at the module setting', () => {
		const error = fluentApiError(node, 403, { code: 'rest_forbidden' }, { module: 'Companies' });
		expect(error.message).toBe('FluentCRM refused the companies request');
		expect(error.description).toContain('Experimental Features');
	});

	it('adds the operation hint to a 422 description', () => {
		const error = fluentApiError(
			node,
			422,
			{ message: 'Event tracking is disabled' },
			{ hint: 'Turn on event tracking.' },
		);
		expect(error.description).toContain('Turn on event tracking.');
	});

	it('hides the framework not-found text', () => {
		const error = fluentApiError(node, 404, {
			message: 'No query results for model [FluentCrm\\App\\Models\\Company] 99',
		});
		expect(error.message).toBe("FluentCRM couldn't find that record");
	});

	it('uses the vendor message when only error_code comes with it', () => {
		const error = fluentApiError(node, 422, {
			message: 'Event Tracker is not enabled',
			error_code: 'not_enabled',
		});
		expect(error.message).toBe('Event Tracker is not enabled');
	});

	it('does not blame Pro for a missing free route', () => {
		const error = fluentApiError(node, 404, { code: 'rest_no_route' });
		expect(error.message).not.toContain('Pro');
	});

	it('lists validation messages for 422', () => {
		const error = fluentApiError(node, 422, {
			message: 'Validation failed',
			errors: { email: { required: 'Email is required' } },
		});
		expect(`${error.message} ${error.description}`).toContain('Email is required');
	});

	it('treats 5xx as temporary', () => {
		const error = fluentApiError(node, 503, {});
		expect(error.httpCode).toBe('503');
	});
});

describe('validationMessages', () => {
	it('ignores a saved record sent with a failed send', () => {
		expect(
			validationMessages({
				message: 'The provider returned an unexpected response.',
				sent_message: { id: 7, status: 'failed', content: 'Hi' },
			}),
		).toEqual([]);
	});

	it('flattens field → rule → message', () => {
		expect(validationMessages({ errors: { title: { required: 'Title is required' } } })).toEqual([
			'title: Title is required',
		]);
	});
});

describe('failureInSuccess', () => {
	it('catches status false', () => {
		expect(failureInSuccess({ status: false, message: 'Nope' })).toBe('Nope');
	});
	it('catches a missing expected key', () => {
		expect(failureInSuccess({ message: 'Contact not found' }, 'subscriber')).toBe(
			'Contact not found',
		);
	});
	it('passes a normal body', () => {
		expect(failureInSuccess({ subscriber: { id: 1 } }, 'subscriber')).toBeUndefined();
	});
});
