package example;
import org.junit.Test;
import static org.junit.Assert.assertEquals;
public class PriceCalculatorTest {
  @Test public void priceIs100() {
    System.out.println("ASSERTION_REACHED: PriceCalculatorTest.priceIs100");
    assertEquals(100, new PriceCalculator().price());
  }
}
