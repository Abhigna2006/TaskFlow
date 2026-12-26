INSERT INTO tasks(title,priority,due,hours,dependency,status,owner)
SELECT 'Review payment API',1,CURRENT_DATE,4,0,'Ready','' WHERE NOT EXISTS(SELECT 1 FROM tasks);
