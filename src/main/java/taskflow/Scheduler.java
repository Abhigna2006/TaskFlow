package taskflow;

import java.time.LocalDate;
import java.util.*;

public final class Scheduler {
    public record Task(int id, String title, int priority, LocalDate due, int hours,
                       List<Integer> parents, String status, String owner, String skill) {
        Task(int id,String title,int priority,LocalDate due,int hours,int dependency,String status,String owner) {
            this(id,title,priority,due,hours,dependency==0?List.of():List.of(dependency),status,owner,"General");
        }
    }
    public record Plan(int id,String owner) {}
    public static final List<String> TEAM=List.of("Asha","Dev","Noor");
    public static final Map<String,List<String>> SKILLS=Map.of(
        "General",TEAM,"Frontend",List.of("Asha","Noor"),
        "Backend",List.of("Dev","Noor"),"Testing",List.of("Asha","Dev"));
    public static final Comparator<Task> ORDER=Comparator.comparingInt(Task::priority)
        .thenComparing(Task::due).thenComparingInt(Task::id);

    // Kahn's algorithm checks the entire graph, including disconnected components.
    public static void validate(Map<Integer,List<Integer>> graph) {
        Map<Integer,Integer> remaining=new HashMap<>();
        Map<Integer,List<Integer>> next=new HashMap<>();
        Deque<Integer> queue=new ArrayDeque<>();
        graph.forEach((id,parents)->{
            remaining.put(id,parents.size());
            if(parents.isEmpty()) queue.add(id);
            for(int parent:parents){
                if(!graph.containsKey(parent)) throw new IllegalArgumentException("Unknown prerequisite.");
                next.computeIfAbsent(parent,k->new ArrayList<>()).add(id);
            }
        });
        int visited=0;
        while(!queue.isEmpty()){
            int id=queue.remove(); visited++;
            for(int child:next.getOrDefault(id,List.of()))
                if(remaining.merge(child,-1,Integer::sum)==0) queue.add(child);
        }
        if(visited!=graph.size()) throw new IllegalArgumentException("This dependency creates a cycle.");
    }

    public static List<Plan> plan(List<Task> tasks){return plan(tasks,40);}
    public static List<Plan> plan(List<Task> tasks,int limit){
        if(limit<1||limit>40)throw new IllegalArgumentException("Capacity must be 1–40 hours.");
        Set<Integer> done=new HashSet<>();
        Map<String,Integer> load=new HashMap<>();
        TEAM.forEach(x->load.put(x,0));
        for(Task t:tasks){
            if(t.status().equals("Done"))done.add(t.id());
            if(t.status().equals("Active"))load.merge(t.owner(),t.hours(),Integer::sum);
        }
        var queue=new PriorityQueue<>(ORDER);
        for(Task t:tasks)
            if(t.status().equals("Ready")&&done.containsAll(t.parents()))queue.add(t);
        List<Plan> result=new ArrayList<>();
        while(!queue.isEmpty()){
            Task t=queue.remove();
            SKILLS.get(t.skill()).stream().filter(x->load.get(x)+t.hours()<=limit)
                .min(Comparator.comparingInt(load::get)).ifPresent(owner->{
                    result.add(new Plan(t.id(),owner));
                    load.merge(owner,t.hours(),Integer::sum);
                });
        }
        return result;
    }
}
