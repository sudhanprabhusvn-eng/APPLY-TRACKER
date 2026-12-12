import {
  createInterview,
  deleteInterview,
  getInterviewById,
  listInterviews,
  updateInterview,
} from '../services/interviewService.js';

/**
 * Builds interview CRUD HTTP handlers with optional service injection for testing.
 * @param {{
 *   createFn?: typeof createInterview,
 *   listFn?: typeof listInterviews,
 *   getByIdFn?: typeof getInterviewById,
 *   updateFn?: typeof updateInterview,
 *   deleteFn?: typeof deleteInterview
 * }} [deps]
 */
export function createInterviewController(deps = {}) {
  const createFn = deps.createFn ?? createInterview;
  const listFn = deps.listFn ?? listInterviews;
  const getByIdFn = deps.getByIdFn ?? getInterviewById;
  const updateFn = deps.updateFn ?? updateInterview;
  const deleteFn = deps.deleteFn ?? deleteInterview;

  async function create(req, res, next) {
    try {
      const result = await createFn(req.user.id, req.validatedBody);
      return res.status(201).json({
        success: true,
        message: 'Interview created successfully',
        data: result,
      });
    } catch (error) {
      return next(error);
    }
  }

  async function list(req, res, next) {
    try {
      const result = await listFn(req.user.id, req.validatedQuery);
      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      return next(error);
    }
  }

  async function getById(req, res, next) {
    try {
      const result = await getByIdFn(req.user.id, req.params.id);
      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      return next(error);
    }
  }

  async function update(req, res, next) {
    try {
      const result = await updateFn(req.user.id, req.params.id, req.validatedBody);
      return res.status(200).json({
        success: true,
        message: 'Interview updated successfully',
        data: result,
      });
    } catch (error) {
      return next(error);
    }
  }

  async function remove(req, res, next) {
    try {
      const result = await deleteFn(req.user.id, req.params.id);
      return res.status(200).json({
        success: true,
        message: 'Interview deleted successfully',
        data: result,
      });
    } catch (error) {
      return next(error);
    }
  }

  return {
    create,
    list,
    getById,
    update,
    remove,
  };
}

const defaultController = createInterviewController();

export const { create, list, getById, update, remove } = defaultController;
