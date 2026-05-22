'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    /**
     * Migration: Add contractStage field to Order model
     * - Adds contractStage ENUM column with 10 stages for contract lifecycle tracking
     * - Default value is 'awarded' for backward compatibility
     */

    try {
      const dialect = queryInterface.sequelize.options.dialect;

      if (dialect === 'mysql' || dialect === 'mariadb') {
        // MySQL approach: Add ENUM column
        await queryInterface.addColumn('Orders', 'contractStage', {
          type: Sequelize.ENUM(
            'awarded',
            'contract_generated',
            'vendor_accepted',
            'work_in_progress',
            'deliverables_submitted',
            'client_approved',
            'invoice_submitted',
            'finance_approved',
            'payment_released',
            'contract_closed'
          ),
          defaultValue: 'awarded',
          allowNull: false,
          comment: 'Contract lifecycle stage tracking'
        });
        console.log('Added contractStage column to Orders table');
      } else if (dialect === 'postgres') {
        // PostgreSQL approach
        await queryInterface.sequelize.query(
          `CREATE TYPE enum_Orders_contractStage AS ENUM(
            'awarded',
            'contract_generated',
            'vendor_accepted',
            'work_in_progress',
            'deliverables_submitted',
            'client_approved',
            'invoice_submitted',
            'finance_approved',
            'payment_released',
            'contract_closed'
          )`
        );
        await queryInterface.addColumn('Orders', 'contractStage', {
          type: Sequelize.ENUM(
            'awarded',
            'contract_generated',
            'vendor_accepted',
            'work_in_progress',
            'deliverables_submitted',
            'client_approved',
            'invoice_submitted',
            'finance_approved',
            'payment_released',
            'contract_closed'
          ),
          defaultValue: 'awarded',
          allowNull: false,
        });
        console.log('Added contractStage column to Orders table (PostgreSQL)');
      } else if (dialect === 'sqlite') {
        // SQLite: ENUM not natively supported, but Sequelize handles it
        await queryInterface.addColumn('Orders', 'contractStage', {
          type: Sequelize.STRING,
          defaultValue: 'awarded',
          allowNull: false,
          comment: 'Contract lifecycle stage (awarded, contract_generated, vendor_accepted, etc.)'
        });
        console.log('Added contractStage column to Orders table (SQLite)');
      }
    } catch (err) {
      if (err.message.includes('already exists')) {
        console.log('contractStage column already exists, skipping');
      } else {
        throw err;
      }
    }
  },

  down: async (queryInterface, Sequelize) => {
    /**
     * Rollback: Remove contractStage field
     */
    try {
      const dialect = queryInterface.sequelize.options.dialect;

      if (dialect === 'postgres') {
        // PostgreSQL: Drop column and type
        await queryInterface.removeColumn('Orders', 'contractStage');
        await queryInterface.sequelize.query(
          `DROP TYPE IF EXISTS enum_Orders_contractStage`
        );
      } else {
        // MySQL, SQLite: Just remove the column
        await queryInterface.removeColumn('Orders', 'contractStage');
      }
      console.log('Removed contractStage column from Orders table');
    } catch (err) {
      console.error('Error rolling back migration:', err);
    }
  }
};
