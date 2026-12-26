package taskflow;

import org.junit.jupiter.api.Test;
import java.util.*;
import java.time.LocalDate;
import static taskflow.Scheduler.*;
import static org.junit.jupiter.api.Assertions.*;

class SchedulerTest {
    Task task(int id,int p,int day,int dep) {
        return new Task(id,"Task",p,LocalDate.of(2027,1,day),2,dep,"Ready","");
    }
    @Test void deterministicOrder(){
        assertEquals(List.of(2,3,4,1),plan(List.of(task(1,3,1,0),task(4,1,4,0),
            task(3,1,2,0),task(2,1,2,0))).stream().map(Plan::id).toList());
    }
    @Test void blockedWorkWaits(){
        assertEquals(1,plan(List.of(task(1,2,3,0),task(2,1,3,1))).size());
    }
    @Test void completedParentReleasesWork(){
        var done=new Task(1,"Done",1,LocalDate.now(),8,0,"Done","Dev");
        assertEquals(List.of(new Plan(2,"Asha")),plan(List.of(done,task(2,1,3,1))));
    }
    @Test void respectsCurrentLoad(){
        var active=new Task(1,"Active",1,LocalDate.now(),8,0,"Active","Asha");
        assertEquals(List.of(new Plan(2,"Dev"),new Plan(3,"Noor")),plan(List.of(active,task(2,2,3,0),task(3,2,3,0))));
    }
    @Test void rejectsIndirectCycle(){
        assertThrows(IllegalArgumentException.class,()->validate(Map.of(1,List.of(2),2,List.of(3),3,List.of(1))));
    }
    @Test void skipsOversizeAndRespectsSkills(){
        var large=new Task(1,"Large",1,LocalDate.now(),10,List.of(),"Ready","","General");
        var small=new Task(2,"Small",2,LocalDate.now(),3,List.of(),"Ready","","Backend");
        assertEquals(List.of(new Plan(2,"Dev")),plan(List.of(large,small),4));
    }
    @Test void needsEveryParent(){
        var child=new Task(3,"Release",1,LocalDate.now(),3,List.of(1,2),"Ready","","General");
        var done=new Task(1,"First",1,LocalDate.now(),2,0,"Done","Dev");
        assertEquals(List.of(),plan(List.of(child,done)));
    }
}
