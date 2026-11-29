import { sendSuccess } from '../utils/apiResponse.js';

function buildContext(req) {
  return {
    requestId: req.requestId,
    ip: req.ip,
    userAgent: req.get('user-agent') || '',
  };
}

export function createAdminController({ adminService }) {
  return {
    async reauthenticate(req, res) {
      const result = await adminService.reauthenticate(req.auth.userId, req.body.password);
      return sendSuccess(res, 200, result);
    },

    async getStats(_req, res) {
      const stats = await adminService.getStats();
      return sendSuccess(res, 200, { stats });
    },

    async listUsers(req, res) {
      const { users, meta } = await adminService.listUsers(req.query);
      return sendSuccess(res, 200, { users }, meta);
    },

    async getUserDetail(req, res) {
      const user = await adminService.getUserDetail(
        req.auth.userId,
        req.auth.role,
        req.params.id,
        buildContext(req),
      );
      return sendSuccess(res, 200, { user });
    },

    async updateUserStatus(req, res) {
      const user = await adminService.updateUserStatus(
        req.auth.userId,
        req.auth.role,
        req.params.id,
        req.body,
        buildContext(req),
      );
      return sendSuccess(res, 200, { user });
    },

    async updateUserRole(req, res) {
      const user = await adminService.updateUserRole(
        req.auth.userId,
        req.auth.role,
        req.params.id,
        req.body,
        req.get('x-admin-reauth'),
        buildContext(req),
      );
      return sendSuccess(res, 200, { user });
    },

    async revokeUserSessions(req, res) {
      await adminService.revokeUserSessions(
        req.auth.userId,
        req.auth.role,
        req.params.id,
        buildContext(req),
      );
      return res.status(204).end();
    },

    async getUserPortfolio(req, res) {
      const portfolio = await adminService.getUserPortfolio(
        req.auth.userId,
        req.auth.role,
        req.params.id,
        buildContext(req),
      );
      return sendSuccess(res, 200, { portfolio });
    },

    async getUserOrders(req, res) {
      const { orders, meta } = await adminService.getUserOrders(
        req.auth.userId,
        req.auth.role,
        req.params.id,
        req.query,
        buildContext(req),
      );
      return sendSuccess(res, 200, { orders }, meta);
    },

    async adjustUserBalance(req, res) {
      const portfolio = await adminService.adjustUserBalance(
        req.auth.userId,
        req.auth.role,
        req.params.id,
        req.body,
        buildContext(req),
      );
      return sendSuccess(res, 200, { portfolio });
    },

    async listStocks(req, res) {
      const { stocks, meta } = await adminService.listStocks(req.query);
      return sendSuccess(res, 200, { stocks }, meta);
    },

    async createStock(req, res) {
      const stock = await adminService.createStock(
        req.auth.userId,
        req.auth.role,
        req.body,
        buildContext(req),
      );
      return sendSuccess(res, 201, { stock });
    },

    async updateStock(req, res) {
      const stock = await adminService.updateStock(
        req.auth.userId,
        req.auth.role,
        req.params.symbol,
        req.body,
        buildContext(req),
      );
      return sendSuccess(res, 200, { stock });
    },

    async toggleStockTrading(req, res) {
      const result = await adminService.toggleStockTrading(
        req.auth.userId,
        req.auth.role,
        req.params.symbol,
        req.body,
        req.get('x-admin-reauth'),
        buildContext(req),
      );
      return sendSuccess(res, 200, result);
    },

    async listOrders(req, res) {
      const { orders, meta } = await adminService.listOrders(req.query);
      return sendSuccess(res, 200, { orders }, meta);
    },

    async listAuditLogs(req, res) {
      const { auditLogs, meta } = await adminService.listAuditLogs(req.query);
      return sendSuccess(res, 200, { auditLogs }, meta);
    },

    async getSuspiciousActivity(req, res) {
      const result = await adminService.getSuspiciousActivity(
        req.auth.userId,
        req.auth.role,
        buildContext(req),
      );
      return sendSuccess(res, 200, result);
    },

    async getSettings(_req, res) {
      const settings = await adminService.getSettings();
      return sendSuccess(res, 200, { settings });
    },

    async updateSettings(req, res) {
      const settings = await adminService.updateSettings(
        req.auth.userId,
        req.auth.role,
        req.body,
        req.get('x-admin-reauth'),
        buildContext(req),
      );
      return sendSuccess(res, 200, { settings });
    },
  };
}
