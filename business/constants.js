// ============================================================
// constants.js - fixed lists used for validation on the server
// (The same lists are repeated in api.js for the dropdowns.)
// ============================================================
module.exports = {
  // The 4 expense groups used by the Expenses page
  EXPENSE_CATEGORIES: ['Food', 'Needs', 'Wants', 'Needs to Pay'],

  // Old category names (from earlier versions) -> the group they now belong to.
  // This keeps old expenses working in the charts and reports.
  LEGACY_CATEGORIES: {
    Rent: 'Needs to Pay', Electricity: 'Needs to Pay', Water: 'Needs to Pay',
    School: 'Needs', Transportation: 'Needs', Other: 'Wants',
  },

  // Payment types a student can put on the Calendar
  PAYMENT_TYPES: ['Dorm Rent', 'Electricity Bill', 'Water Bill', 'Internet Bill', 'Other Bills'],

  // Bills the landlord can create: category -> the types that belong to it
  BILL_TYPES: {
    'Rent': ['Dorm Rent', 'Apartment Rent'],
    'Utilities Bill': ['Electricity', 'Water', 'WiFi'],
  },

  FEEDBACK_CATEGORIES: ['Maintenance', 'Facilities', 'Cleanliness', 'Management', 'WiFi & Utilities', 'General'],
  ANNOUNCEMENT_TAGS: ['General', 'Maintenance', 'Payment', 'Rules', 'Urgent', 'Event'],
};