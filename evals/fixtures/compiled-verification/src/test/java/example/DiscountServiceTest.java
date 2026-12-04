package example;
import org.junit.Test;
import static org.junit.Assert.assertEquals;
public class DiscountServiceTest {
  @Test public void discountIs10Percent() {
    System.out.println("ASSERTION_REACHED: DiscountServiceTest.discountIs10Percent");
    assertEquals(90, new DiscountService().apply(100));
  }
}
