import { getDashboardAnalytics } from '../services/analyticsService.js';

/**
 * Builds analytics HTTP handlers with optional service injection for testing.
 * @param {{ getDashboardFn?: typeof getDashboardAnalytics }} [deps]
 */
export function createAnalyticsController(deps = {}) {
  const getDashboardFn = deps.getDashboardFn ?? getDashboardAnalytics;

  async function getDashboard(req, res, next) {
    try {
      const result = await getDashboardFn(req.user.id, req.validatedQuery);
      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      return next(error);
    }
  }

  return {
    getDashboard,
  };
}

const defaultController = createAnalyticsController();

export const { getDashboard } = defaultController;
