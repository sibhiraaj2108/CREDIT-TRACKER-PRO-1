/**
 * Editable "Still to take" grouping rules per category code.
 * Edit this file whenever your department updates course choices.
 *
 * Block types:
 *  - { type: 'required', label, codes: [...] }
 *  - { type: 'choose_one', label, codes: [...] }
 *  - { type: 'choose_path', label, paths: [{ label, codes: [...] }, ...] }
 *  - { type: 'optional', label, codes: [...] }
 */
export const PLAN_RULES = {
  PC: {
    blocks: [
      {
        type: 'required',
        label: 'All required',
        codes: ['CS3408', 'CS3404', 'CS3406', 'CS3409', 'CS3411'],
      },
    ],
  },

  ES: {
    blocks: [
      {
        type: 'choose_one',
        label: 'Choose ONE of the following',
        codes: ['CS3306', 'CS3308', 'EC2309'],
      },
    ],
  },

  EEC: {
    blocks: [
      {
        type: 'required',
        label: 'Required',
        codes: ['CS3701'],
      },
      {
        type: 'choose_path',
        label: 'Choose ONE path',
        paths: [
          { label: 'Path A (both courses)', codes: ['CS3702', 'CS3703'] },
          { label: 'Path B', codes: ['SH6802'] },
        ],
      },
      {
        type: 'required',
        label: 'Required',
        codes: ['SH6710', 'SH6711', 'SH6712'],
      },
      {
        type: 'choose_one',
        label: 'Choose ONE of the following',
        codes: ['SH6713', '19EY706'],
      },
      {
        type: 'optional',
        label: 'Optional (check with department)',
        codes: ['SH6707'],
      },
    ],
  },

  MC: {
    fallbackNote: 'Check with your department',
    blocks: [],
  },

  OE: {
    emptyNoteTemplate: (left) => `${left} credits needed. No courses listed yet.`,
    blocks: [],
  },

  PE: {
    blocks: [],
  },
};
