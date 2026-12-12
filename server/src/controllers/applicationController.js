import {
  createApplication,
  deleteApplication,
  exportApplicationsCsv,
  getApplicationById,
  listApplications,
  updateApplication,
} from '../services/applicationService.js';

/**
 * Builds application CRUD HTTP handlers with optional service injection for testing.
 * @param {{
 *   createFn?: typeof createApplication,
 *   listFn?: typeof listApplications,
 *   exportFn?: typeof exportApplicationsCsv,
 *   getByIdFn?: typeof getApplicationById,
 *   updateFn?: typeof updateApplication,
 *   deleteFn?: typeof deleteApplication
 * }} [deps]
 */
export function createApplicationController(deps = {}) {
  const createFn = deps.createFn ?? createApplication;
  const listFn = deps.listFn ?? listApplications;
  const exportFn = deps.exportFn ?? exportApplicationsCsv;
  const getByIdFn = deps.getByIdFn ?? getApplicationById;
  const updateFn = deps.updateFn ?? updateApplication;
  const deleteFn = deps.deleteFn ?? deleteApplication;

  async function create(req, res, next) {
    try {
      const result = await createFn(req.user.id, req.validatedBody);
      return res.status(201).json({
        success: true,
        message: 'Application created successfully',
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
        message: 'Application updated successfully',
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
        message: 'Application deleted successfully',
        data: result,
      });
    } catch (error) {
      return next(error);
    }
  }

  async function exportCsv(req, res, next) {
    try {
      const csvContent = await exportFn(req.user.id, req.validatedQuery);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="applytrack-applications.csv"'
      );
      return res.status(200).send(csvContent);
    } catch (error) {
      return next(error);
    }
  }

  return {
    create,
    list,
    exportCsv,
    getById,
    update,
    remove,
  };
}

const defaultController = createApplicationController();

export const { create, list, exportCsv, getById, update, remove } = defaultController;
