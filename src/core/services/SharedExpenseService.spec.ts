import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SharedExpenseService } from './SharedExpenseService';
import { ApiClient } from '../../infrastructure/api/api-client';

vi.mock('../../infrastructure/api/api-client', () => ({
  ApiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('SharedExpenseService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('wraps every household and invitation route with its exact path and method', async () => {
    vi.mocked(ApiClient.get).mockResolvedValue([] as never);
    vi.mocked(ApiClient.post).mockResolvedValue({} as never);
    vi.mocked(ApiClient.patch).mockResolvedValue({} as never);
    vi.mocked(ApiClient.delete).mockResolvedValue({} as never);

    await SharedExpenseService.listHouseholds('tok');
    await SharedExpenseService.createHousehold('Casa', 'tok');
    await SharedExpenseService.getHousehold('h1', 'tok');
    await SharedExpenseService.renameHousehold('h1', 'Nueva', 'tok');
    await SharedExpenseService.deleteHousehold('h1', 'tok');
    await SharedExpenseService.listMembers('h1', 'tok');
    await SharedExpenseService.removeMember('h1', 'u2', 'tok');
    await SharedExpenseService.leaveHousehold('h1', 'tok');
    await SharedExpenseService.invite('h1', 'mama@example.com', 'tok');
    await SharedExpenseService.listSentInvitations('h1', 'tok');
    await SharedExpenseService.listMyInvitations('tok');
    await SharedExpenseService.acceptInvitation('inv-1', 'tok');
    await SharedExpenseService.declineInvitation('inv-2', 'tok');
    await SharedExpenseService.cancelInvitation('h1', 'inv-3', 'tok');

    expect(ApiClient.get).toHaveBeenCalledWith('/households', 'tok');
    expect(ApiClient.post).toHaveBeenCalledWith(
      '/households',
      { name: 'Casa' },
      'tok',
    );
    expect(ApiClient.get).toHaveBeenCalledWith('/households/h1', 'tok');
    expect(ApiClient.patch).toHaveBeenCalledWith(
      '/households/h1',
      { name: 'Nueva' },
      'tok',
    );
    expect(ApiClient.delete).toHaveBeenCalledWith('/households/h1', 'tok');
    expect(ApiClient.get).toHaveBeenCalledWith('/households/h1/members', 'tok');
    expect(ApiClient.delete).toHaveBeenCalledWith(
      '/households/h1/members/u2',
      'tok',
    );
    expect(ApiClient.post).toHaveBeenCalledWith(
      '/households/h1/leave',
      {},
      'tok',
    );
    expect(ApiClient.post).toHaveBeenCalledWith(
      '/households/h1/invitations',
      { email: 'mama@example.com' },
      'tok',
    );
    expect(ApiClient.get).toHaveBeenCalledWith(
      '/households/h1/invitations',
      'tok',
    );
    expect(ApiClient.get).toHaveBeenCalledWith('/invitations/me', 'tok');
    expect(ApiClient.post).toHaveBeenCalledWith(
      '/invitations/inv-1/accept',
      {},
      'tok',
    );
    expect(ApiClient.post).toHaveBeenCalledWith(
      '/invitations/inv-2/decline',
      {},
      'tok',
    );
    expect(ApiClient.delete).toHaveBeenCalledWith(
      '/households/h1/invitations/inv-3',
      'tok',
    );
  });

  it('wraps every template, bill, balance and settlement route', async () => {
    vi.mocked(ApiClient.get).mockResolvedValue([] as never);
    vi.mocked(ApiClient.post).mockResolvedValue({} as never);
    vi.mocked(ApiClient.patch).mockResolvedValue({} as never);
    vi.mocked(ApiClient.delete).mockResolvedValue({} as never);

    const templatePayload = {
      name: 'Alquiler',
      estimatedAmount: 900,
      nextDueDate: '2026-12-01',
      payerUserId: 'u1',
      participants: [{ userId: 'u1' }],
    };
    const billPayload = {
      name: 'Supermercado',
      amount: 100,
      payerUserId: 'u1',
      participants: [{ userId: 'u1' }],
    };

    await SharedExpenseService.listTemplates('h1', 'tok');
    await SharedExpenseService.createTemplate('h1', templatePayload, 'tok');
    await SharedExpenseService.updateTemplate(
      'h1',
      't1',
      { name: 'Alquiler 2' },
      'tok',
    );
    await SharedExpenseService.deleteTemplate('h1', 't1', 'tok');
    await SharedExpenseService.listBills('h1', {}, 'tok');
    await SharedExpenseService.listBills(
      'h1',
      { status: 'OPEN', from: '2026-01-01', to: '2026-12-31' },
      'tok',
    );
    await SharedExpenseService.createBill('h1', billPayload, 'tok');
    await SharedExpenseService.confirmPeriod(
      'h1',
      't1',
      { periodKey: '2026-12', amount: 120 },
      'tok',
    );
    await SharedExpenseService.getBill('h1', 'b1', 'tok');
    await SharedExpenseService.updateBill('h1', 'b1', { amount: 130 }, 'tok');
    await SharedExpenseService.updateBillPayerCategory(
      'h1',
      'b1',
      'cat-own',
      'tok',
    );
    await SharedExpenseService.voidBill('h1', 'b1', 'tok');
    await SharedExpenseService.linkPayerTransaction('h1', 'b1', 'tx-1', 'tok');
    await SharedExpenseService.unlinkPayerTransaction('h1', 'b1', 'tok');
    await SharedExpenseService.listBalances('h1', 'tok');
    await SharedExpenseService.markPaid(
      'h1',
      'b1',
      's1',
      { amount: 30 },
      'tok',
    );
    await SharedExpenseService.recordPayment(
      'h1',
      'b1',
      's1',
      { amount: 30 },
      'tok',
    );
    await SharedExpenseService.confirmSettlement(
      'st1',
      { creditorAccountId: 'a1' },
      'tok',
    );
    await SharedExpenseService.rejectSettlement('st1', { reason: 'no' }, 'tok');

    expect(ApiClient.get).toHaveBeenCalledWith(
      '/households/h1/templates',
      'tok',
    );
    expect(ApiClient.post).toHaveBeenCalledWith(
      '/households/h1/templates',
      templatePayload,
      'tok',
    );
    expect(ApiClient.patch).toHaveBeenCalledWith(
      '/households/h1/templates/t1',
      { name: 'Alquiler 2' },
      'tok',
    );
    expect(ApiClient.delete).toHaveBeenCalledWith(
      '/households/h1/templates/t1',
      'tok',
    );
    expect(ApiClient.get).toHaveBeenCalledWith('/households/h1/bills', 'tok');
    expect(ApiClient.get).toHaveBeenCalledWith(
      '/households/h1/bills?status=OPEN&from=2026-01-01&to=2026-12-31',
      'tok',
    );
    expect(ApiClient.post).toHaveBeenCalledWith(
      '/households/h1/bills',
      billPayload,
      'tok',
    );
    expect(ApiClient.post).toHaveBeenCalledWith(
      '/households/h1/templates/t1/confirm-period',
      { periodKey: '2026-12', amount: 120 },
      'tok',
    );
    expect(ApiClient.get).toHaveBeenCalledWith(
      '/households/h1/bills/b1',
      'tok',
    );
    expect(ApiClient.patch).toHaveBeenCalledWith(
      '/households/h1/bills/b1',
      { amount: 130 },
      'tok',
    );
    expect(ApiClient.patch).toHaveBeenCalledWith(
      '/households/h1/bills/b1',
      { payerCategoryId: 'cat-own' },
      'tok',
    );
    expect(ApiClient.post).toHaveBeenCalledWith(
      '/households/h1/bills/b1/void',
      {},
      'tok',
    );
    expect(ApiClient.post).toHaveBeenCalledWith(
      '/households/h1/bills/b1/link-payer-transaction',
      { transactionId: 'tx-1' },
      'tok',
    );
    expect(ApiClient.delete).toHaveBeenCalledWith(
      '/households/h1/bills/b1/link-payer-transaction',
      'tok',
    );
    expect(ApiClient.get).toHaveBeenCalledWith(
      '/households/h1/balances',
      'tok',
    );
    expect(ApiClient.post).toHaveBeenCalledWith(
      '/households/h1/bills/b1/shares/s1/settlements',
      { amount: 30 },
      'tok',
    );
    expect(ApiClient.post).toHaveBeenCalledWith(
      '/households/h1/bills/b1/shares/s1/record-payment',
      { amount: 30 },
      'tok',
    );
    expect(ApiClient.post).toHaveBeenCalledWith(
      '/settlements/st1/confirm',
      { creditorAccountId: 'a1' },
      'tok',
    );
    expect(ApiClient.post).toHaveBeenCalledWith(
      '/settlements/st1/reject',
      { reason: 'no' },
      'tok',
    );
  });
});
