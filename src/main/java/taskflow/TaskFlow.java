package taskflow;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;
import java.time.LocalDate;
import java.util.*;
import static taskflow.Scheduler.*;

@SpringBootApplication
@RestController
public class TaskFlow {
    private final JdbcTemplate db;
    private final TransactionTemplate tx;

    public TaskFlow(JdbcTemplate db, TransactionTemplate tx) {
        this.db=db;
        this.tx=tx;
    }
    public static void main(String[] args) { SpringApplication.run(TaskFlow.class,args); }

    @GetMapping("/api/tasks")
    public synchronized List<Task> tasks() {
        Map<Integer,List<Integer>> edges = new HashMap<>();
        db.query("SELECT * FROM prerequisites ORDER BY parent_id", (org.springframework.jdbc.core.RowCallbackHandler) r -> {
            edges.computeIfAbsent(r.getInt("task_id"),k->new ArrayList<>()).add(r.getInt("parent_id"));
        });
        return db.query("SELECT t.*,s.skill FROM tasks t LEFT JOIN skills s ON s.task_id=t.id ORDER BY t.id", (r,i) ->
            new Task(r.getInt("id"),r.getString("title"),r.getInt("priority"),
                r.getDate("due").toLocalDate(),r.getInt("hours"),edges.getOrDefault(r.getInt("id"),r.getInt("dependency")==0?List.of():List.of(r.getInt("dependency"))),
                r.getString("status"),r.getString("owner"),Objects.requireNonNullElse(r.getString("skill"),"General")));
    }
    public record Change(String action,int id,String title,int priority,LocalDate due,int hours,int dependency,
                         List<Integer> parents,String skill,Integer capacity,List<Plan> expected) {}

    @GetMapping("/api/preview")
    public synchronized List<Plan> preview(@RequestParam int capacity){
        return plan(tasks(),capacity);
    }
    private static void require(boolean valid,String message) {
        if(!valid) throw new IllegalArgumentException(message);
    }

    // A single server owns the board. Hold the monitor until the database commit finishes.
    @PostMapping("/api/tasks")
    public synchronized List<Task> change(@RequestBody Change c) {
        return tx.execute(transaction -> {
            List<Task> current=tasks();
            var item=current.stream().filter(t->t.id()==c.id()).findFirst();
            switch (Objects.requireNonNullElse(c.action(),"")) {
                case "add","edit" -> {
                    require(c.title()!=null && !c.title().isBlank() && c.title().length()<=100 &&
                        c.due()!=null && c.priority()>=1 && c.priority()<=3 &&
                        c.hours()>0 && c.hours()<=40,"Check title, priority, date and hours.");
                    boolean add=c.action().equals("add");
                    int id=add?db.queryForObject("SELECT COALESCE(MAX(id),0)+1 FROM tasks",Integer.class):c.id();
                    String skill=Objects.requireNonNullElse(c.skill(),"General");
                    require(SKILLS.containsKey(skill),"Unknown skill.");
                    var parents=c.parents()!=null?c.parents():(c.dependency()==0?List.<Integer>of():List.of(c.dependency()));
                    require(parents.stream().allMatch(Objects::nonNull) && new HashSet<>(parents).size()==parents.size(),"Invalid prerequisites.");
                    Map<Integer,List<Integer>> graph=new HashMap<>();
                    current.forEach(t->graph.put(t.id(),t.parents()));
                    graph.put(id,parents);
                    validate(graph);
                    if(add) db.update("INSERT INTO tasks(id,title,priority,due,hours,dependency,status,owner) VALUES(?,?,?,?,?,0,'Ready','')",
                        id,c.title().strip(),c.priority(),c.due(),c.hours());
                    else {
                        require(item.isPresent() && item.get().status().equals("Ready"),"Only queued tasks can be edited.");
                        db.update("UPDATE tasks SET title=?,priority=?,due=?,hours=?,dependency=0 WHERE id=?",
                            c.title().strip(),c.priority(),c.due(),c.hours(),c.id());
                    }
                    db.update("DELETE FROM prerequisites WHERE task_id=?",id);
                    for(int parent:parents)db.update("INSERT INTO prerequisites VALUES(?,?)",id,parent);
                    db.update("DELETE FROM skills WHERE task_id=?",id);
                    db.update("INSERT INTO skills VALUES(?,?)",id,skill);
                }
                case "return" -> require(db.update("UPDATE tasks SET status='Ready',owner='' WHERE id=? AND status='Active'",c.id())==1,"Task is not active.");
                case "schedule" -> {
                    var proposed=plan(current,c.capacity()==null?40:c.capacity());
                    require(c.expected()==null || proposed.equals(c.expected()),"Assignments changed. Preview again.");
                    for(Plan p:proposed) db.update("UPDATE tasks SET status='Active',owner=? WHERE id=?",p.owner(),p.id());
                }
                case "finish" -> require(db.update("UPDATE tasks SET status='Done' WHERE id=? AND status='Active'",c.id())==1,"Task is not active.");
                case "delete" -> {
                    require(current.stream().noneMatch(t->t.parents().contains(c.id())),"Remove the dependency first.");
                    require(db.update("DELETE FROM tasks WHERE id=? AND status='Ready'",c.id())==1,"Only queued tasks can be deleted.");
                }
                default -> throw new IllegalArgumentException("Unknown operation.");
            }
            return tasks();
        });
    }
    @ExceptionHandler(IllegalArgumentException.class)
    @ResponseStatus(org.springframework.http.HttpStatus.BAD_REQUEST)
    public Map<String,String> error(IllegalArgumentException e){return Map.of("message",e.getMessage());}
}
