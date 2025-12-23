import React, { useState, useEffect } from 'react';
import {
  Box,
  Paper,
  Typography,
  Card,
  CardContent,
  Grid,
  IconButton,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  Switch,
  FormControlLabel,
  Tooltip,
  Alert
} from '@mui/material';
import {
  DragHandle,
  Settings as SettingsIcon,
  Visibility as VisibilityIcon,
  VisibilityOff as VisibilityOffIcon,
  GridView as GridViewIcon,
  Save as SaveIcon,
  Restore as RestoreIcon
} from '@mui/icons-material';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  rectSortingStrategy,
} from '@dnd-kit/sortable';
import {
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

// Sortable Widget Component
const SortableWidget = ({ id, children, disabled }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <Paper
        sx={{
          position: 'relative',
          cursor: isDragging ? 'grabbing' : 'grab',
          '&:hover .drag-handle': {
            opacity: 1
          }
        }}
        {...attributes}
        {...listeners}
      >
        <IconButton
          className="drag-handle"
          sx={{
            position: 'absolute',
            top: 8,
            right: 8,
            opacity: 0,
            transition: 'opacity 0.2s',
            zIndex: 1,
            backgroundColor: 'rgba(0,0,0,0.1)',
            '&:hover': {
              backgroundColor: 'rgba(0,0,0,0.2)'
            }
          }}
        >
          <DragHandle fontSize="small" />
        </IconButton>
        {children}
      </Paper>
    </div>
  );
};

const PersonalizableDashboard = ({ widgets, onLayoutChange }) => {
  const [items, setItems] = useState(widgets);
  const [hiddenWidgets, setHiddenWidgets] = useState([]);
  const [customizationMode, setCustomizationMode] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  useEffect(() => {
    // Зареждане на запазен layout от localStorage
    const savedLayout = localStorage.getItem('dashboardLayout');
    const savedHidden = localStorage.getItem('dashboardHiddenWidgets');
    
    if (savedLayout) {
      try {
        const layout = JSON.parse(savedLayout);
        setItems(layout);
      } catch (error) {
        console.error('Error loading saved layout:', error);
      }
    }
    
    if (savedHidden) {
      try {
        const hidden = JSON.parse(savedHidden);
        setHiddenWidgets(hidden);
      } catch (error) {
        console.error('Error loading hidden widgets:', error);
      }
    }
  }, []);

  const handleDragEnd = (event) => {
    const { active, over } = event;

    if (active.id !== over?.id) {
      setItems((items) => {
        const oldIndex = items.findIndex(item => item.id === active.id);
        const newIndex = items.findIndex(item => item.id === over.id);

        const newItems = arrayMove(items, oldIndex, newIndex);
        
        // Запазване в localStorage
        localStorage.setItem('dashboardLayout', JSON.stringify(newItems));
        
        // Извикване на callback
        if (onLayoutChange) {
          onLayoutChange(newItems);
        }
        
        return newItems;
      });
    }
  };

  const toggleWidgetVisibility = (widgetId) => {
    setHiddenWidgets(prev => {
      const newHidden = prev.includes(widgetId)
        ? prev.filter(id => id !== widgetId)
        : [...prev, widgetId];
      
      // Запазване в localStorage
      localStorage.setItem('dashboardHiddenWidgets', JSON.stringify(newHidden));
      
      return newHidden;
    });
  };

  const resetToDefault = () => {
    setItems(widgets);
    setHiddenWidgets([]);
    localStorage.removeItem('dashboardLayout');
    localStorage.removeItem('dashboardHiddenWidgets');
    
    if (onLayoutChange) {
      onLayoutChange(widgets);
    }
  };

  const saveCurrentLayout = () => {
    localStorage.setItem('dashboardLayout', JSON.stringify(items));
    localStorage.setItem('dashboardHiddenWidgets', JSON.stringify(hiddenWidgets));
    setCustomizationMode(false);
  };

  // Филтриране на видимите widget-и
  const visibleItems = items.filter(item => !hiddenWidgets.includes(item.id));

  return (
    <Box>
      {/* Контроли за персонализиране */}
      <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="h4" fontWeight="bold">
          <GridViewIcon sx={{ mr: 1, verticalAlign: 'middle' }} />
          Персонализирано табло
        </Typography>
        
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button
            variant={customizationMode ? 'contained' : 'outlined'}
            startIcon={<SettingsIcon />}
            onClick={() => setCustomizationMode(!customizationMode)}
          >
            {customizationMode ? 'Завърши' : 'Персонализирай'}
          </Button>
          
          <Button
            variant="outlined"
            startIcon={<VisibilityIcon />}
            onClick={() => setSettingsOpen(true)}
          >
            Настройки
          </Button>
        </Box>
      </Box>

      {/* Режим на персонализиране */}
      {customizationMode && (
        <Alert severity="info" sx={{ mb: 3 }}>
          <Typography variant="body2">
            <strong>Режим на персонализиране:</strong> Можете да плъзгате widget-ите за да ги пренаредите. 
            Използвайте иконката с точки в горния десен ъгъл на всеки widget.
          </Typography>
          <Box sx={{ mt: 1, display: 'flex', gap: 1 }}>
            <Button size="small" startIcon={<SaveIcon />} onClick={saveCurrentLayout}>
              Запази
            </Button>
            <Button size="small" startIcon={<RestoreIcon />} onClick={resetToDefault}>
              Върни по подразбиране
            </Button>
          </Box>
        </Alert>
      )}

      {/* Dashboard Grid */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext items={visibleItems.map(item => item.id)} strategy={rectSortingStrategy}>
          <Grid container spacing={3}>
            {visibleItems.map((widget) => (
              <Grid item xs={widget.width || 12} md={widget.width || 6} key={widget.id}>
                <SortableWidget id={widget.id} disabled={!customizationMode}>
                  {widget.component}
                </SortableWidget>
              </Grid>
            ))}
          </Grid>
        </SortableContext>
      </DndContext>

      {/* Dialog за настройки на видимост */}
      <Dialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <VisibilityIcon sx={{ mr: 1 }} />
            Настройки на видимост
          </Box>
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" paragraph>
            Изберете кои widget-и да се показват в таблото:
          </Typography>
          
          <List>
            {items.map((widget) => (
              <ListItem key={widget.id} divider>
                <ListItemIcon>
                  {hiddenWidgets.includes(widget.id) ? 
                    <VisibilityOffIcon color="disabled" /> : 
                    <VisibilityIcon color="primary" />
                  }
                </ListItemIcon>
                <ListItemText 
                  primary={widget.title}
                  secondary={widget.description}
                />
                <FormControlLabel
                  control={
                    <Switch
                      checked={!hiddenWidgets.includes(widget.id)}
                      onChange={() => toggleWidgetVisibility(widget.id)}
                    />
                  }
                  label={hiddenWidgets.includes(widget.id) ? 'Скрит' : 'Видим'}
                />
              </ListItem>
            ))}
          </List>
        </DialogContent>
        <DialogActions>
          <Button onClick={resetToDefault} color="error">
            Възстанови всички
          </Button>
          <Button onClick={() => setSettingsOpen(false)}>
            Затвори
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default PersonalizableDashboard;