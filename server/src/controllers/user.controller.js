import { sendSuccess } from '../utils/apiResponse.js';

export function createUserController({ userService }) {
  return {
    async getMe(req, res) {
      const user = await userService.getMe(req.auth.userId);
      return sendSuccess(res, 200, { user });
    },

    async updateMe(req, res) {
      const user = await userService.updateMe(req.auth.userId, req.body);
      return sendSuccess(res, 200, { user });
    },

    async deactivateMe(req, res) {
      await userService.deactivateMe(req.auth.userId, req.body.password, {
        requestId: req.requestId,
        ip: req.ip,
        userAgent: req.get('user-agent') || '',
      });
      return res.status(204).send();
    },
  };
}
