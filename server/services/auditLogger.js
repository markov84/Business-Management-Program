// Audit Logger - Система за проследяване на действия

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

class AuditLogger {
  constructor() {
    this.logDir = path.join(__dirname, '..', 'logs', 'audit');
    this.maxLogSize = 10 * 1024 * 1024; // 10MB per log file
    this.maxLogFiles = 30; // Keep 30 log files
    this.rotationInterval = 24 * 60 * 60 * 1000; // Daily rotation
    
    // Ensure log directory exists
    this.ensureLogDirectory();
    
    // Start log rotation timer
    this.startLogRotation();
    
    // In-memory storage for recent activities (last 1000 entries)
    this.recentActivities = [];
    this.maxRecentActivities = 1000;
  }

  // Ensure log directory exists
  ensureLogDirectory() {
    try {
      if (!fs.existsSync(this.logDir)) {
        fs.mkdirSync(this.logDir, { recursive: true });
      }
    } catch (error) {
      console.error('Error creating audit log directory:', error);
    }
  }

  // Generate unique log entry ID
  generateLogId() {
    return crypto.randomBytes(8).toString('hex');
  }

  // Get current log file path
  getCurrentLogFile() {
    const today = new Date().toISOString().split('T')[0];
    return path.join(this.logDir, `audit-${today}.log`);
  }

  // Format log entry
  formatLogEntry(entry) {
    return JSON.stringify({
      id: this.generateLogId(),
      timestamp: new Date().toISOString(),
      ...entry
    }) + '\n';
  }

  // Write log entry
  writeLogEntry(entry) {
    try {
      const logFile = this.getCurrentLogFile();
      const formattedEntry = this.formatLogEntry(entry);
      
      // Write to file
      fs.appendFileSync(logFile, formattedEntry);
      
      // Add to recent activities
      const logEntry = JSON.parse(formattedEntry.trim());
      this.recentActivities.unshift(logEntry);
      
      // Keep only recent activities
      if (this.recentActivities.length > this.maxRecentActivities) {
        this.recentActivities = this.recentActivities.slice(0, this.maxRecentActivities);
      }
      
    } catch (error) {
      console.error('Error writing audit log:', error);
    }
  }

  // Log user authentication events
  logAuth(userId, action, details = {}) {
    this.writeLogEntry({
      category: 'AUTH',
      action: action,
      userId: userId,
      level: 'INFO',
      details: {
        userAgent: details.userAgent,
        ipAddress: details.ipAddress,
        sessionId: details.sessionId,
        ...details
      }
    });
  }

  // Log data access events
  logDataAccess(userId, resource, action, details = {}) {
    this.writeLogEntry({
      category: 'DATA_ACCESS',
      action: action,
      userId: userId,
      resource: resource,
      level: 'INFO',
      details: {
        resourceId: details.resourceId,
        query: details.query,
        resultCount: details.resultCount,
        ...details
      }
    });
  }

  // Log data modification events
  logDataModification(userId, resource, action, details = {}) {
    this.writeLogEntry({
      category: 'DATA_MODIFICATION',
      action: action,
      userId: userId,
      resource: resource,
      level: 'WARNING',
      details: {
        resourceId: details.resourceId,
        oldValues: details.oldValues,
        newValues: details.newValues,
        affectedFields: details.affectedFields,
        ...details
      }
    });
  }

  // Log security events
  logSecurity(action, level = 'WARNING', details = {}) {
    this.writeLogEntry({
      category: 'SECURITY',
      action: action,
      userId: details.userId || null,
      level: level,
      details: {
        ipAddress: details.ipAddress,
        userAgent: details.userAgent,
        threat: details.threat,
        blocked: details.blocked || false,
        ...details
      }
    });
  }

  // Log system events
  logSystem(action, level = 'INFO', details = {}) {
    this.writeLogEntry({
      category: 'SYSTEM',
      action: action,
      userId: null,
      level: level,
      details: {
        service: details.service,
        error: details.error,
        performance: details.performance,
        ...details
      }
    });
  }

  // Log business events
  logBusiness(userId, action, details = {}) {
    this.writeLogEntry({
      category: 'BUSINESS',
      action: action,
      userId: userId,
      level: 'INFO',
      details: {
        transactionId: details.transactionId,
        amount: details.amount,
        currency: details.currency,
        products: details.products,
        customer: details.customer,
        ...details
      }
    });
  }

  // Get recent activities
  getRecentActivities(limit = 100, category = null, userId = null) {
    let activities = [...this.recentActivities];

    // Filter by category
    if (category) {
      activities = activities.filter(a => a.category === category);
    }

    // Filter by user
    if (userId) {
      activities = activities.filter(a => a.userId === userId);
    }

    return activities.slice(0, limit);
  }

  // Search audit logs
  async searchLogs(criteria = {}) {
    try {
      const {
        startDate,
        endDate,
        category,
        action,
        userId,
        level,
        limit = 1000
      } = criteria;

      let allLogs = [];

      // Get all log files in date range
      const logFiles = this.getLogFilesInRange(startDate, endDate);

      for (const logFile of logFiles) {
        if (fs.existsSync(logFile)) {
          const content = fs.readFileSync(logFile, 'utf8');
          const lines = content.trim().split('\n').filter(line => line.length > 0);
          
          for (const line of lines) {
            try {
              const entry = JSON.parse(line);
              
              // Apply filters
              if (category && entry.category !== category) continue;
              if (action && entry.action !== action) continue;
              if (userId && entry.userId !== userId) continue;
              if (level && entry.level !== level) continue;
              
              allLogs.push(entry);
            } catch (parseError) {
              console.error('Error parsing log entry:', parseError);
            }
          }
        }
      }

      // Sort by timestamp (newest first)
      allLogs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

      return allLogs.slice(0, limit);
    } catch (error) {
      console.error('Error searching logs:', error);
      return [];
    }
  }

  // Get log files in date range
  getLogFilesInRange(startDate, endDate) {
    const files = [];
    
    if (!startDate || !endDate) {
      // Return recent files if no date range specified
      return [this.getCurrentLogFile()];
    }

    const start = new Date(startDate);
    const end = new Date(endDate);
    
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const dateStr = d.toISOString().split('T')[0];
      const logFile = path.join(this.logDir, `audit-${dateStr}.log`);
      files.push(logFile);
    }

    return files;
  }

  // Get audit statistics
  getAuditStatistics(days = 7) {
    try {
      const endDate = new Date();
      const startDate = new Date(endDate.getTime() - (days * 24 * 60 * 60 * 1000));
      
      const logs = this.searchLogs({
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        limit: 10000
      });

      const stats = {
        totalEvents: 0,
        categories: {},
        actions: {},
        levels: {},
        users: {},
        dailyActivity: {},
        topUsers: [],
        topActions: [],
        securityEvents: 0,
        errorEvents: 0
      };

      // Initialize daily activity
      for (let i = 0; i < days; i++) {
        const date = new Date(endDate.getTime() - (i * 24 * 60 * 60 * 1000));
        const dateStr = date.toISOString().split('T')[0];
        stats.dailyActivity[dateStr] = 0;
      }

      // Process logs
      logs.forEach(log => {
        stats.totalEvents++;
        
        // Count by category
        stats.categories[log.category] = (stats.categories[log.category] || 0) + 1;
        
        // Count by action
        stats.actions[log.action] = (stats.actions[log.action] || 0) + 1;
        
        // Count by level
        stats.levels[log.level] = (stats.levels[log.level] || 0) + 1;
        
        // Count by user
        if (log.userId) {
          stats.users[log.userId] = (stats.users[log.userId] || 0) + 1;
        }
        
        // Daily activity
        const logDate = new Date(log.timestamp).toISOString().split('T')[0];
        if (stats.dailyActivity.hasOwnProperty(logDate)) {
          stats.dailyActivity[logDate]++;
        }
        
        // Security events
        if (log.category === 'SECURITY') {
          stats.securityEvents++;
        }
        
        // Error events
        if (log.level === 'ERROR') {
          stats.errorEvents++;
        }
      });

      // Top users
      stats.topUsers = Object.entries(stats.users)
        .sort(([,a], [,b]) => b - a)
        .slice(0, 10)
        .map(([userId, count]) => ({ userId, count }));

      // Top actions
      stats.topActions = Object.entries(stats.actions)
        .sort(([,a], [,b]) => b - a)
        .slice(0, 10)
        .map(([action, count]) => ({ action, count }));

      return stats;
    } catch (error) {
      console.error('Error getting audit statistics:', error);
      return null;
    }
  }

  // Start log rotation
  startLogRotation() {
    // Run immediately
    this.rotateOldLogs();
    
    // Run daily
    setInterval(() => {
      this.rotateOldLogs();
    }, this.rotationInterval);
  }

  // Rotate old log files
  rotateOldLogs() {
    try {
      const files = fs.readdirSync(this.logDir)
        .filter(file => file.startsWith('audit-') && file.endsWith('.log'))
        .map(file => ({
          name: file,
          path: path.join(this.logDir, file),
          stat: fs.statSync(path.join(this.logDir, file))
        }))
        .sort((a, b) => b.stat.mtime - a.stat.mtime);

      // Remove old files beyond max count
      if (files.length > this.maxLogFiles) {
        const filesToDelete = files.slice(this.maxLogFiles);
        filesToDelete.forEach(file => {
          try {
            fs.unlinkSync(file.path);
            console.log(`Deleted old audit log: ${file.name}`);
          } catch (deleteError) {
            console.error(`Error deleting audit log ${file.name}:`, deleteError);
          }
        });
      }

      // Compress large files (optional)
      files.forEach(file => {
        if (file.stat.size > this.maxLogSize) {
          // Here you could implement compression logic
          console.log(`Large audit log detected: ${file.name} (${file.stat.size} bytes)`);
        }
      });

    } catch (error) {
      console.error('Error rotating audit logs:', error);
    }
  }

  // Create middleware for automatic logging
  createAuditMiddleware() {
    return (req, res, next) => {
      const startTime = Date.now();
      const originalSend = res.send;

      // Override res.send to capture response
      res.send = function(data) {
        const endTime = Date.now();
        const duration = endTime - startTime;

        // Log the API call
        const userId = req.user ? req.user.userId : null;
        const ipAddress = req.ip || req.connection.remoteAddress;
        const userAgent = req.get('User-Agent');

        // Determine action based on method and path
        const action = `${req.method} ${req.route ? req.route.path : req.path}`;
        
        // Log data access
        if (req.method === 'GET') {
          auditLogger.logDataAccess(userId, req.path, action, {
            query: req.query,
            params: req.params,
            ipAddress,
            userAgent,
            duration,
            statusCode: res.statusCode
          });
        } 
        // Log data modification
        else if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
          auditLogger.logDataModification(userId, req.path, action, {
            body: req.body,
            params: req.params,
            ipAddress,
            userAgent,
            duration,
            statusCode: res.statusCode
          });
        }

        // Call original send
        originalSend.call(this, data);
      };

      next();
    };
  }
}

const auditLogger = new AuditLogger();
export default auditLogger;