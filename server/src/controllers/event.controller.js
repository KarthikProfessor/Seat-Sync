const eventService = require('../services/event.service');

exports.list = async (req, res) => res.json(await eventService.listEvents(req.validQuery));
exports.get = async (req, res) => res.json(await eventService.getEvent(req.params.id));
exports.create = async (req, res) =>
  res.status(201).json(await eventService.createEvent(req.body, req.user.id));
